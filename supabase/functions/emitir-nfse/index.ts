import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { decode as base64Decode, encode as base64Encode } from "https://deno.land/std@0.224.0/encoding/base64.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Sefin Nacional endpoints
const SEFIN_HOMOLOGACAO = "https://sefin.producaorestrita.nfse.gov.br/API/SefinNacional/nfse";
const SEFIN_PRODUCAO = "https://sefin.nfse.gov.br/SefinNacional/nfse";

interface EmitirRequest {
  nota_id: string;
  senha_certificado: string;
  ambiente: "homologacao" | "producao";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Authenticate user
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Não autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) {
      return new Response(JSON.stringify({ error: "Token inválido" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const userId = claimsData.claims.sub as string;

    // Parse request
    const body: EmitirRequest = await req.json();
    const { nota_id, senha_certificado, ambiente } = body;

    if (!nota_id || !senha_certificado) {
      return new Response(
        JSON.stringify({ error: "nota_id e senha_certificado são obrigatórios" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 1. Fetch nota fiscal data
    const { data: nota, error: notaError } = await supabase
      .from("notas_fiscais")
      .select("*")
      .eq("id", nota_id)
      .eq("user_id", userId)
      .single();

    if (notaError || !nota) {
      return new Response(
        JSON.stringify({ error: "Nota fiscal não encontrada" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 2. Fetch profile (prestador data)
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("*")
      .eq("user_id", userId)
      .single();

    if (profileError || !profile) {
      return new Response(
        JSON.stringify({ error: "Perfil do prestador não encontrado. Configure seus dados em Configurações." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!profile.cnpj || !profile.razao_social || !profile.codigo_ibge_municipio) {
      return new Response(
        JSON.stringify({ error: "CNPJ, Razão Social e Código IBGE do município são obrigatórios. Configure em Configurações." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 3. Fetch certificate
    const { data: certificado, error: certError } = await supabase
      .from("certificados")
      .select("*")
      .eq("user_id", userId)
      .eq("ativo", true)
      .single();

    if (certError || !certificado) {
      return new Response(
        JSON.stringify({ error: "Certificado digital não encontrado ou inativo. Faça o upload em Certificado Digital." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 4. Download the .pfx file from storage
    const { data: fileData, error: fileError } = await supabase.storage
      .from("certificados")
      .download(certificado.storage_path);

    if (fileError || !fileData) {
      return new Response(
        JSON.stringify({ error: "Erro ao baixar certificado: " + (fileError?.message || "arquivo não encontrado") }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 5. Parse the PFX certificate using Web Crypto + manual PKCS12 parsing
    // Since we can't use node-forge in Deno edge functions easily,
    // we'll use a different approach: send the raw PFX to parse
    const pfxBuffer = await fileData.arrayBuffer();
    const pfxBytes = new Uint8Array(pfxBuffer);

    let certPem: string;
    let keyPem: string;

    try {
      const parsed = await parsePkcs12(pfxBytes, senha_certificado);
      certPem = parsed.certPem;
      keyPem = parsed.keyPem;
    } catch (e: any) {
      return new Response(
        JSON.stringify({ error: "Erro ao abrir certificado. Verifique a senha: " + e.message }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 6. Generate DPS XML
    const tpAmb = ambiente === "producao" ? "1" : "2";
    const now = new Date();
    const dhEmi = now.toISOString().replace(/\.\d+Z$/, "-03:00");
    const dCompet = now.toISOString().split("T")[0];
    const cnpjLimpo = profile.cnpj.replace(/\D/g, "");
    const tomadorDocLimpo = nota.tomador_doc.replace(/\D/g, "");
    const serie = "1".padStart(5, "0");
    const nDPS = String(nota.numero).padStart(15, "0");
    const codMun = profile.codigo_ibge_municipio;

    // Build IdDPS: "DPS" + CodMun(7) + TipoInscFed(1) + InscFed(14) + Serie(5) + nDPS(15)
    const tipoInsc = cnpjLimpo.length === 14 ? "1" : "2";
    const inscFed = cnpjLimpo.padStart(14, "0");
    const idDPS = `DPS${codMun}${tipoInsc}${inscFed}${serie}${nDPS}`;

    // Determine tomador type
    const tomadorIsCnpj = tomadorDocLimpo.length === 14;
    const tomadorDocTag = tomadorIsCnpj
      ? `<CNPJ>${tomadorDocLimpo}</CNPJ>`
      : `<CPF>${tomadorDocLimpo}</CPF>`;

    // Build codigo tributação nacional from servico_codigo (LC 116)
    // Convert "1.01" -> "010100" (6 digits)
    let cTribNac = "010100";
    if (nota.servico_codigo) {
      const parts = nota.servico_codigo.replace(/\s/g, "").split(".");
      if (parts.length === 2) {
        cTribNac = parts[0].padStart(2, "0") + parts[1].padStart(2, "0") + "00";
      }
    }

    // ISS retention type
    const tipoRetISSQN = nota.iss_retido ? "2" : "1";

    // Build tomador address XML
    let tomadorEndXml = "";
    if (nota.tomador_endereco || nota.tomador_cidade) {
      tomadorEndXml = `<end>`;
      if (nota.tomador_endereco) tomadorEndXml += `<xLgr>${escapeXml(nota.tomador_endereco)}</xLgr>`;
      if (nota.tomador_numero) tomadorEndXml += `<nro>${escapeXml(nota.tomador_numero)}</nro>`;
      if (nota.tomador_complemento) tomadorEndXml += `<xCpl>${escapeXml(nota.tomador_complemento)}</xCpl>`;
      if (nota.tomador_bairro) tomadorEndXml += `<xBairro>${escapeXml(nota.tomador_bairro)}</xBairro>`;
      // We'd need tomador's IBGE code here - use prestador's as fallback
      tomadorEndXml += `<cMun>${codMun}</cMun>`;
      if (nota.tomador_uf) tomadorEndXml += `<UF>${nota.tomador_uf}</UF>`;
      tomadorEndXml += `</end>`;
    }

    // Prestador address
    let prestEndXml = `<end>`;
    if (profile.endereco) prestEndXml += `<xLgr>${escapeXml(profile.endereco)}</xLgr>`;
    if (profile.numero) prestEndXml += `<nro>${escapeXml(profile.numero)}</nro>`;
    if (profile.complemento) prestEndXml += `<xCpl>${escapeXml(profile.complemento)}</xCpl>`;
    if (profile.bairro) prestEndXml += `<xBairro>${escapeXml(profile.bairro)}</xBairro>`;
    prestEndXml += `<cMun>${codMun}</cMun>`;
    if (profile.uf) prestEndXml += `<UF>${profile.uf}</UF>`;
    if (profile.cep) prestEndXml += `<CEP>${profile.cep.replace(/\D/g, "")}</CEP>`;
    prestEndXml += `</end>`;

    // Simples Nacional option - derive from regime_tributario
    let opSimpNac = "1"; // Default: Não Optante
    if (profile.regime_tributario) {
      const rt = profile.regime_tributario.toLowerCase();
      if (rt.includes("mei")) opSimpNac = "2";
      else if (rt.includes("simples")) opSimpNac = "3";
    }

    // Regime especial
    let regEspTrib = "0"; // Nenhum

    const vServ = Number(nota.valor_servico || 0).toFixed(2);
    const vDeducao = Number(nota.valor_deducoes || 0).toFixed(2);
    const pAliq = Number(nota.aliquota_iss || 0).toFixed(2);
    const vISS = Number(nota.valor_iss || 0).toFixed(2);
    const vPIS = Number(nota.valor_pis || 0).toFixed(2);
    const vCOFINS = Number(nota.valor_cofins || 0).toFixed(2);
    const vINSS = Number(nota.valor_inss || 0).toFixed(2);
    const vIR = Number(nota.valor_ir || 0).toFixed(2);
    const vLiq = Number(nota.valor_liquido || 0).toFixed(2);

    const dpsXml = `<?xml version="1.0" encoding="UTF-8"?>` +
      `<DPS xmlns="http://www.sped.fazenda.gov.br/nfse">` +
      `<infDPS Id="${idDPS}" versao="1.00">` +
      `<tpAmb>${tpAmb}</tpAmb>` +
      `<dhEmi>${dhEmi}</dhEmi>` +
      `<verAplic>LovableNFSe1.0</verAplic>` +
      `<serie>${serie}</serie>` +
      `<nDPS>${nDPS}</nDPS>` +
      `<dCompet>${dCompet}</dCompet>` +
      `<tpEmit>1</tpEmit>` +
      `<cLocEmi>${codMun}</cLocEmi>` +
      `<opSimpNac>${opSimpNac}</opSimpNac>` +
      `<regEspTrib>${regEspTrib}</regEspTrib>` +
      `<prest>` +
      `<CNPJ>${cnpjLimpo}</CNPJ>` +
      (profile.inscricao_municipal ? `<IM>${profile.inscricao_municipal}</IM>` : "") +
      `<xNome>${escapeXml(profile.razao_social)}</xNome>` +
      prestEndXml +
      (profile.telefone ? `<fone>${profile.telefone.replace(/\D/g, "")}</fone>` : "") +
      (profile.email ? `<email>${escapeXml(profile.email)}</email>` : "") +
      `</prest>` +
      `<toma>` +
      tomadorDocTag +
      `<xNome>${escapeXml(nota.tomador_nome)}</xNome>` +
      (nota.tomador_inscricao_municipal ? `<IM>${nota.tomador_inscricao_municipal}</IM>` : "") +
      tomadorEndXml +
      (nota.tomador_telefone ? `<fone>${nota.tomador_telefone.replace(/\D/g, "")}</fone>` : "") +
      (nota.tomador_email ? `<email>${escapeXml(nota.tomador_email)}</email>` : "") +
      `</toma>` +
      `<serv>` +
      `<cServ>` +
      `<cTribNac>${cTribNac}</cTribNac>` +
      (nota.servico_cnae ? `<CNAE>${nota.servico_cnae.replace(/\D/g, "")}</CNAE>` : "") +
      `<xDescServ>${escapeXml(nota.servico_discriminacao)}</xDescServ>` +
      `</cServ>` +
      `<cMunInc>${codMun}</cMunInc>` +
      `</serv>` +
      `<valores>` +
      `<vServPrest>` +
      `<vServ>${vServ}</vServ>` +
      (Number(vDeducao) > 0 ? `<vDeducao>${vDeducao}</vDeducao>` : "") +
      `</vServPrest>` +
      `<trib>` +
      `<tribMun>` +
      `<tribISSQN>1</tribISSQN>` +
      `<cMunInc>${codMun}</cMunInc>` +
      `<pAliq>${pAliq}</pAliq>` +
      `<tpRetISSQN>${tipoRetISSQN}</tpRetISSQN>` +
      `</tribMun>` +
      (Number(vPIS) > 0 || Number(vCOFINS) > 0 ? 
        `<tribFed>` +
        (Number(vPIS) > 0 ? `<vPIS>${vPIS}</vPIS>` : "") +
        (Number(vCOFINS) > 0 ? `<vCOFINS>${vCOFINS}</vCOFINS>` : "") +
        (Number(vINSS) > 0 ? `<vINSS>${vINSS}</vINSS>` : "") +
        (Number(vIR) > 0 ? `<vIR>${vIR}</vIR>` : "") +
        `</tribFed>` : "") +
      `<totTrib>` +
      `<vTotTrib>0.00</vTotTrib>` +
      `<indTotTrib>0</indTotTrib>` +
      `</totTrib>` +
      `</trib>` +
      `</valores>` +
      `</infDPS>` +
      `</DPS>`;

    // 7. Sign the DPS XML with XMLDSIG
    const signedXml = await signXml(dpsXml, idDPS, keyPem, certPem);

    // 8. GZip compress
    const encoder = new TextEncoder();
    const xmlBytes = encoder.encode(signedXml);
    
    const compressedStream = new Blob([xmlBytes]).stream().pipeThrough(
      new CompressionStream("gzip")
    );
    const compressedBuffer = await new Response(compressedStream).arrayBuffer();
    const gzipB64 = base64Encode(new Uint8Array(compressedBuffer));

    // 9. Send to Sefin Nacional via mTLS
    const sefinUrl = ambiente === "producao" ? SEFIN_PRODUCAO : SEFIN_HOMOLOGACAO;
    
    const httpClient = Deno.createHttpClient({
      certChain: certPem,
      privateKey: keyPem,
    });

    const sefinResponse = await fetch(sefinUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
      },
      body: JSON.stringify({ dpsXmlGZipB64: gzipB64 }),
      client: httpClient,
    });

    const responseText = await sefinResponse.text();
    httpClient.close();

    let responseData: any;
    try {
      responseData = JSON.parse(responseText);
    } catch {
      responseData = { rawResponse: responseText };
    }

    if (sefinResponse.status === 201) {
      // Success - update nota with chave de acesso
      const chaveAcesso = responseData.chaveAcesso;
      const nfseXml = responseData.nfseXmlGZipB64;

      await supabase
        .from("notas_fiscais")
        .update({
          status: "emitida",
          // Store additional info as needed
        })
        .eq("id", nota_id)
        .eq("user_id", userId);

      return new Response(
        JSON.stringify({
          success: true,
          chaveAcesso,
          idDps: responseData.idDps,
          ambiente: responseData.tipoAmbiente,
          nfseXmlGZipB64: nfseXml,
          alertas: responseData.alertas,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    } else {
      // Error from Sefin
      const erros = responseData.erros || [responseData.erro] || [{ mensagem: responseText }];
      
      await supabase
        .from("notas_fiscais")
        .update({ status: "rejeitada" })
        .eq("id", nota_id)
        .eq("user_id", userId);

      return new Response(
        JSON.stringify({
          success: false,
          httpStatus: sefinResponse.status,
          erros,
          dpsXmlPreview: signedXml.substring(0, 500) + "...",
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
  } catch (error: any) {
    console.error("Error in emitir-nfse:", error);
    return new Response(
      JSON.stringify({ error: "Erro interno: " + error.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

// ===== Helper Functions =====

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Parse a PKCS#12 (.pfx) file and extract certificate and private key in PEM format.
 * Uses forge-like manual parsing via Deno's native crypto where possible.
 */
async function parsePkcs12(
  pfxBytes: Uint8Array,
  password: string
): Promise<{ certPem: string; keyPem: string }> {
  // We use a dynamic import of node-forge via esm.sh for PKCS12 parsing
  // This is the most reliable way to handle .pfx files
  const forge = await import("https://esm.sh/node-forge@1.3.1");

  const pfxAsn1 = forge.asn1.fromDer(forge.util.decode64(base64Encode(pfxBytes)));
  const pfx = forge.pkcs12.pkcs12FromAsn1(pfxAsn1, password);

  // Extract certificate
  const certBags = pfx.getBags({ bagType: forge.pki.oids.certBag });
  const certBag = certBags[forge.pki.oids.certBag];
  if (!certBag || certBag.length === 0) {
    throw new Error("Nenhum certificado encontrado no arquivo .pfx");
  }

  // Find the end-entity cert (not CA)
  let cert = certBag[0].cert;
  for (const bag of certBag) {
    if (bag.cert) {
      const isCA = bag.cert.extensions?.some(
        (ext: any) => ext.name === "basicConstraints" && ext.cA
      );
      if (!isCA) {
        cert = bag.cert;
        break;
      }
    }
  }

  if (!cert) {
    throw new Error("Certificado não encontrado no arquivo .pfx");
  }

  // Extract private key
  const keyBags = pfx.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag });
  const keyBag = keyBags[forge.pki.oids.pkcs8ShroudedKeyBag];
  if (!keyBag || keyBag.length === 0) {
    throw new Error("Chave privada não encontrada no arquivo .pfx");
  }

  const privateKey = keyBag[0].key;
  if (!privateKey) {
    throw new Error("Chave privada não pôde ser extraída");
  }

  const certPem = forge.pki.certificateToPem(cert);
  const keyPem = forge.pki.privateKeyToPem(privateKey);

  return { certPem, keyPem };
}

/**
 * Sign XML with XMLDSIG (enveloped signature).
 * Implements RSA-SHA1 signature as required by the NFS-e Nacional standard.
 */
async function signXml(
  xml: string,
  referenceId: string,
  keyPem: string,
  certPem: string
): Promise<string> {
  const forge = await import("https://esm.sh/node-forge@1.3.1");

  // Extract the content to be signed (infDPS element)
  const infDPSMatch = xml.match(/<infDPS[^>]*>[\s\S]*<\/infDPS>/);
  if (!infDPSMatch) {
    throw new Error("Elemento infDPS não encontrado no XML");
  }

  // Canonical form of the infDPS (simplified C14N - already canonical since we build it)
  let canonicalInfDPS = infDPSMatch[0];
  // Add namespace if not present
  if (!canonicalInfDPS.includes('xmlns=')) {
    canonicalInfDPS = canonicalInfDPS.replace(
      '<infDPS',
      '<infDPS xmlns="http://www.sped.fazenda.gov.br/nfse"'
    );
  }

  // 1. Compute SHA-1 digest of the canonicalized infDPS
  const digestBytes = forge.md.sha1.create().update(canonicalInfDPS, "utf8").digest();
  const digestB64 = forge.util.encode64(digestBytes.getBytes());

  // 2. Build SignedInfo
  const signedInfo =
    `<SignedInfo xmlns="http://www.w3.org/2000/09/xmldsig#">` +
    `<CanonicalizationMethod Algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315"/>` +
    `<SignatureMethod Algorithm="http://www.w3.org/2000/09/xmldsig#rsa-sha1"/>` +
    `<Reference URI="#${referenceId}">` +
    `<Transforms>` +
    `<Transform Algorithm="http://www.w3.org/2000/09/xmldsig#enveloped-signature"/>` +
    `<Transform Algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315"/>` +
    `</Transforms>` +
    `<DigestMethod Algorithm="http://www.w3.org/2000/09/xmldsig#sha1"/>` +
    `<DigestValue>${digestB64}</DigestValue>` +
    `</Reference>` +
    `</SignedInfo>`;

  // 3. Sign the SignedInfo with RSA-SHA1
  const privateKey = forge.pki.privateKeyFromPem(keyPem);
  const md = forge.md.sha1.create();
  md.update(signedInfo, "utf8");
  const signatureBytes = privateKey.sign(md);
  const signatureB64 = forge.util.encode64(signatureBytes);

  // 4. Extract certificate DER bytes for X509Certificate
  const certDer = certPem
    .replace(/-----BEGIN CERTIFICATE-----/g, "")
    .replace(/-----END CERTIFICATE-----/g, "")
    .replace(/\s/g, "");

  // 5. Build the Signature element
  const signatureElement =
    `<Signature xmlns="http://www.w3.org/2000/09/xmldsig#">` +
    signedInfo +
    `<SignatureValue>${signatureB64}</SignatureValue>` +
    `<KeyInfo>` +
    `<X509Data>` +
    `<X509Certificate>${certDer}</X509Certificate>` +
    `</X509Data>` +
    `</KeyInfo>` +
    `</Signature>`;

  // 6. Insert Signature into the DPS XML (after </infDPS>, before </DPS>)
  const signedXml = xml.replace("</DPS>", signatureElement + "</DPS>");

  return signedXml;
}
