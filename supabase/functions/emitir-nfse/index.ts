import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { encode as base64Encode } from "https://deno.land/std@0.224.0/encoding/base64.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Sefin Nacional endpoints
const SEFIN_HOMOLOGACAO = "https://sefin.producaorestrita.nfse.gov.br/SefinNacional/nfse";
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
    console.log("emitir-nfse: início da execução");

    // Authenticate user
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      console.log("emitir-nfse: sem authorization header");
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

    // Use getUser instead of getClaims (which doesn't exist in this version)
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData?.user) {
      console.log("emitir-nfse: erro de autenticação", userError?.message);
      return new Response(JSON.stringify({ error: "Token inválido" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const userId = userData.user.id;
    console.log("emitir-nfse: usuário autenticado", userId);

    // Parse request
    const body: EmitirRequest = await req.json();
    const { nota_id, senha_certificado, ambiente } = body;
    console.log("emitir-nfse: nota_id=", nota_id, "ambiente=", ambiente);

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
      console.log("emitir-nfse: nota não encontrada", notaError?.message);
      return new Response(
        JSON.stringify({ error: "Nota fiscal não encontrada" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    console.log("emitir-nfse: nota encontrada, número:", nota.numero);

    // 2. Fetch profile (prestador data)
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("*")
      .eq("user_id", userId)
      .single();

    if (profileError || !profile) {
      console.log("emitir-nfse: perfil não encontrado", profileError?.message);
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
    console.log("emitir-nfse: perfil ok, CNPJ:", profile.cnpj);

    // 3. Fetch certificate
    const { data: certificado, error: certError } = await supabase
      .from("certificados")
      .select("*")
      .eq("user_id", userId)
      .eq("ativo", true)
      .single();

    if (certError || !certificado) {
      console.log("emitir-nfse: certificado não encontrado", certError?.message);
      return new Response(
        JSON.stringify({ error: "Certificado digital não encontrado ou inativo. Faça o upload em Certificado Digital." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    console.log("emitir-nfse: certificado encontrado:", certificado.nome_arquivo);

    // 4. Download the .pfx file from storage
    const { data: fileData, error: fileError } = await supabase.storage
      .from("certificados")
      .download(certificado.storage_path);

    if (fileError || !fileData) {
      console.log("emitir-nfse: erro ao baixar certificado", fileError?.message);
      return new Response(
        JSON.stringify({ error: "Erro ao baixar certificado: " + (fileError?.message || "arquivo não encontrado") }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    console.log("emitir-nfse: certificado baixado com sucesso");

    // 5. Parse the PFX certificate using node-forge
    const pfxBuffer = await fileData.arrayBuffer();
    const pfxBytes = new Uint8Array(pfxBuffer);

    let certPem: string;
    let keyPem: string;

    try {
      console.log("emitir-nfse: parsing certificado PFX...");
      const parsed = await parsePkcs12(pfxBytes, senha_certificado);
      certPem = parsed.certPem;
      keyPem = parsed.keyPem;
      console.log("emitir-nfse: certificado parsed com sucesso");
    } catch (e: any) {
      console.log("emitir-nfse: erro ao parsear certificado:", e.message);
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

    const tipoInsc = cnpjLimpo.length === 14 ? "1" : "2";
    const inscFed = cnpjLimpo.padStart(14, "0");
    const idDPS = `DPS${codMun}${tipoInsc}${inscFed}${serie}${nDPS}`;

    const tomadorIsCnpj = tomadorDocLimpo.length === 14;
    const tomadorDocTag = tomadorIsCnpj
      ? `<CNPJ>${tomadorDocLimpo}</CNPJ>`
      : `<CPF>${tomadorDocLimpo}</CPF>`;

    let cTribNac = "010100";
    if (nota.servico_codigo) {
      const parts = nota.servico_codigo.replace(/\s/g, "").split(".");
      if (parts.length === 2) {
        cTribNac = parts[0].padStart(2, "0") + parts[1].padStart(2, "0") + "00";
      }
    }

    const tipoRetISSQN = nota.iss_retido ? "2" : "1";

    let tomadorEndXml = "";
    if (nota.tomador_endereco || nota.tomador_cidade) {
      tomadorEndXml = `<end>`;
      if (nota.tomador_endereco) tomadorEndXml += `<xLgr>${escapeXml(nota.tomador_endereco)}</xLgr>`;
      if (nota.tomador_numero) tomadorEndXml += `<nro>${escapeXml(nota.tomador_numero)}</nro>`;
      if (nota.tomador_complemento) tomadorEndXml += `<xCpl>${escapeXml(nota.tomador_complemento)}</xCpl>`;
      if (nota.tomador_bairro) tomadorEndXml += `<xBairro>${escapeXml(nota.tomador_bairro)}</xBairro>`;
      tomadorEndXml += `<cMun>${codMun}</cMun>`;
      if (nota.tomador_uf) tomadorEndXml += `<UF>${nota.tomador_uf}</UF>`;
      tomadorEndXml += `</end>`;
    }

    let prestEndXml = `<end>`;
    if (profile.endereco) prestEndXml += `<xLgr>${escapeXml(profile.endereco)}</xLgr>`;
    if (profile.numero) prestEndXml += `<nro>${escapeXml(profile.numero)}</nro>`;
    if (profile.complemento) prestEndXml += `<xCpl>${escapeXml(profile.complemento)}</xCpl>`;
    if (profile.bairro) prestEndXml += `<xBairro>${escapeXml(profile.bairro)}</xBairro>`;
    prestEndXml += `<cMun>${codMun}</cMun>`;
    if (profile.uf) prestEndXml += `<UF>${profile.uf}</UF>`;
    if (profile.cep) prestEndXml += `<CEP>${profile.cep.replace(/\D/g, "")}</CEP>`;
    prestEndXml += `</end>`;

    let opSimpNac = "1";
    if (profile.regime_tributario) {
      const rt = profile.regime_tributario.toLowerCase();
      if (rt.includes("mei")) opSimpNac = "2";
      else if (rt.includes("simples")) opSimpNac = "3";
    }

    const regEspTrib = "0";

    const vServ = Number(nota.valor_servico || 0).toFixed(2);
    const vDeducao = Number(nota.valor_deducoes || 0).toFixed(2);
    const pAliq = Number(nota.aliquota_iss || 0).toFixed(2);
    const vISS = Number(nota.valor_iss || 0).toFixed(2);
    const vPIS = Number(nota.valor_pis || 0).toFixed(2);
    const vCOFINS = Number(nota.valor_cofins || 0).toFixed(2);
    const vINSS = Number(nota.valor_inss || 0).toFixed(2);
    const vIR = Number(nota.valor_ir || 0).toFixed(2);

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

    console.log("emitir-nfse: DPS XML gerado, tamanho:", dpsXml.length);

    // 7. Sign the DPS XML with XMLDSIG
    let signedXml: string;
    try {
      signedXml = await signXml(dpsXml, idDPS, keyPem, certPem);
      console.log("emitir-nfse: XML assinado com sucesso");
    } catch (e: any) {
      console.error("emitir-nfse: erro ao assinar XML:", e.message);
      return new Response(
        JSON.stringify({ error: "Erro ao assinar XML: " + e.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 8. GZip compress
    const encoder = new TextEncoder();
    const xmlBytes = encoder.encode(signedXml);
    
    const compressedStream = new Blob([xmlBytes]).stream().pipeThrough(
      new CompressionStream("gzip")
    );
    const compressedBuffer = await new Response(compressedStream).arrayBuffer();
    const gzipB64 = base64Encode(new Uint8Array(compressedBuffer));
    console.log("emitir-nfse: XML comprimido, tamanho base64:", gzipB64.length);

    // 9. Send to Sefin Nacional
    const sefinUrl = ambiente === "producao" ? SEFIN_PRODUCAO : SEFIN_HOMOLOGACAO;
    console.log("emitir-nfse: enviando para", sefinUrl);

    // Note: mTLS with client certificates is not supported in standard Edge Functions.
    // We send the request without mTLS and let the API handle authentication via the signed XML.
    // If mTLS is strictly required, a dedicated proxy/service would be needed.
    let sefinResponse: Response;
    try {
      sefinResponse = await fetch(sefinUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json",
        },
        body: JSON.stringify({ dpsXmlGZipB64: gzipB64 }),
      });
      console.log("emitir-nfse: resposta Sefin status:", sefinResponse.status);
    } catch (fetchErr: any) {
      console.error("emitir-nfse: erro ao conectar com Sefin:", fetchErr.message);
      
      // Update nota status
      await supabase
        .from("notas_fiscais")
        .update({ status: "erro" })
        .eq("id", nota_id)
        .eq("user_id", userId);

      return new Response(
        JSON.stringify({ 
          error: "Erro ao conectar com o Sefin Nacional: " + fetchErr.message,
          dpsXmlPreview: signedXml.substring(0, 1000) + "...",
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const responseText = await sefinResponse.text();
    console.log("emitir-nfse: resposta Sefin body (primeiros 500 chars):", responseText.substring(0, 500));

    let responseData: any;
    try {
      responseData = JSON.parse(responseText);
    } catch {
      responseData = { rawResponse: responseText };
    }

    if (sefinResponse.status === 201 || sefinResponse.status === 200) {
      const chaveAcesso = responseData.chaveAcesso;

      await supabase
        .from("notas_fiscais")
        .update({ status: "emitida" })
        .eq("id", nota_id)
        .eq("user_id", userId);

      return new Response(
        JSON.stringify({
          success: true,
          chaveAcesso,
          idDps: responseData.idDps,
          ambiente: responseData.tipoAmbiente,
          nfseXmlGZipB64: responseData.nfseXmlGZipB64,
          alertas: responseData.alertas,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    } else {
      const erros = responseData.erros || [responseData.erro] || [{ mensagem: responseText.substring(0, 500) }];
      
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
          dpsXmlPreview: signedXml.substring(0, 1000) + "...",
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
  } catch (error: any) {
    console.error("emitir-nfse: erro geral:", error.message, error.stack);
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

async function parsePkcs12(
  pfxBytes: Uint8Array,
  password: string
): Promise<{ certPem: string; keyPem: string }> {
  const forge = await import("https://esm.sh/node-forge@1.3.1");

  // Convert bytes to forge binary string
  let binaryStr = "";
  for (let i = 0; i < pfxBytes.length; i++) {
    binaryStr += String.fromCharCode(pfxBytes[i]);
  }

  const pfxAsn1 = forge.asn1.fromDer(binaryStr);
  const pfx = forge.pkcs12.pkcs12FromAsn1(pfxAsn1, password);

  const certBags = pfx.getBags({ bagType: forge.pki.oids.certBag });
  const certBag = certBags[forge.pki.oids.certBag];
  if (!certBag || certBag.length === 0) {
    throw new Error("Nenhum certificado encontrado no arquivo .pfx");
  }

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

async function signXml(
  xml: string,
  referenceId: string,
  keyPem: string,
  certPem: string
): Promise<string> {
  const forge = await import("https://esm.sh/node-forge@1.3.1");

  const infDPSMatch = xml.match(/<infDPS[^>]*>[\s\S]*<\/infDPS>/);
  if (!infDPSMatch) {
    throw new Error("Elemento infDPS não encontrado no XML");
  }

  let canonicalInfDPS = infDPSMatch[0];
  if (!canonicalInfDPS.includes('xmlns=')) {
    canonicalInfDPS = canonicalInfDPS.replace(
      '<infDPS',
      '<infDPS xmlns="http://www.sped.fazenda.gov.br/nfse"'
    );
  }

  const digestBytes = forge.md.sha1.create().update(canonicalInfDPS, "utf8").digest();
  const digestB64 = forge.util.encode64(digestBytes.getBytes());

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

  const privateKey = forge.pki.privateKeyFromPem(keyPem);
  const md = forge.md.sha1.create();
  md.update(signedInfo, "utf8");
  const signatureBytes = privateKey.sign(md);
  const signatureB64 = forge.util.encode64(signatureBytes);

  const certDer = certPem
    .replace(/-----BEGIN CERTIFICATE-----/g, "")
    .replace(/-----END CERTIFICATE-----/g, "")
    .replace(/\s/g, "");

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

  const signedXml = xml.replace("</DPS>", signatureElement + "</DPS>");

  return signedXml;
}
