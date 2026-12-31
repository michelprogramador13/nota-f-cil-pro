// deno-lint-ignore-file no-explicit-any
import forge from "npm:node-forge@1.3.1";
import { NS } from "./dps.ts";

export interface Certificado {
  /** Certificado do titular seguido dos intermediários, em DER. */
  cadeia: Uint8Array[];
  chave: any;
  validade: Date;
}

const paraBytes = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const paraDer = (cert: any) => paraBytes(forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes());

export function abrirPfx(arquivo: Uint8Array, senha: string): Certificado {
  const asn1 = forge.asn1.fromDer(forge.util.createBuffer(arquivo));
  const pfx = forge.pkcs12.pkcs12FromAsn1(asn1, senha);

  const { pkcs8ShroudedKeyBag, keyBag, certBag } = forge.pki.oids as any;
  const chaves = [
    ...((pfx.getBags({ bagType: pkcs8ShroudedKeyBag }) as any)[pkcs8ShroudedKeyBag] ?? []),
    ...((pfx.getBags({ bagType: keyBag }) as any)[keyBag] ?? []),
  ];
  const chave = chaves.find((b: any) => b.key)?.key;
  if (!chave) throw new Error("chave privada não encontrada no arquivo");

  const certs = ((pfx.getBags({ bagType: certBag }) as any)[certBag] ?? []).map((b: any) => b.cert).filter(Boolean);
  const titular = certs.find((c: any) => c.publicKey?.n && c.publicKey.n.equals(chave.n));
  if (!titular) throw new Error("certificado do titular não encontrado no arquivo");

  return {
    cadeia: [titular, ...certs.filter((c: any) => c !== titular && c.subject.hash !== c.issuer.hash)].map(paraDer),
    chave,
    validade: titular.validity.notAfter,
  };
}

export function chavePkcs8(chave: any): Uint8Array {
  return paraBytes(forge.asn1.toDer(forge.pki.wrapRsaPrivateKey(forge.pki.privateKeyToAsn1(chave))).getBytes());
}

/** Assina o infDPS (já canônico) e devolve o XML final da DPS. */
export function assinarDps(id: string, infDps: string, cert: Certificado): string {
  const resumo = forge.md.sha1.create().update(infDps, "utf8").digest().getBytes();
  const DS = "http://www.w3.org/2000/09/xmldsig#";
  const C14N = "http://www.w3.org/TR/2001/REC-xml-c14n-20010315";
  // Escrito em forma canônica: o que é assinado precisa ser idêntico ao que o governo recalcula.
  const signedInfo = `<SignedInfo xmlns="${DS}">` +
    `<CanonicalizationMethod Algorithm="${C14N}"></CanonicalizationMethod>` +
    `<SignatureMethod Algorithm="${DS}rsa-sha1"></SignatureMethod>` +
    `<Reference URI="#${id}"><Transforms>` +
    `<Transform Algorithm="${DS}enveloped-signature"></Transform>` +
    `<Transform Algorithm="${C14N}"></Transform></Transforms>` +
    `<DigestMethod Algorithm="${DS}sha1"></DigestMethod>` +
    `<DigestValue>${forge.util.encode64(resumo)}</DigestValue></Reference></SignedInfo>`;

  const assinatura = cert.chave.sign(forge.md.sha1.create().update(signedInfo, "utf8"));
  const x509 = forge.util.encode64(String.fromCharCode(...cert.cadeia[0]));

  return `<?xml version="1.0" encoding="UTF-8"?><DPS xmlns="${NS}" versao="1.02">${infDps}` +
    `<Signature xmlns="${DS}">${signedInfo}<SignatureValue>${forge.util.encode64(assinatura)}</SignatureValue>` +
    `<KeyInfo><X509Data><X509Certificate>${x509}</X509Certificate></X509Data></KeyInfo></Signature></DPS>`;
}
