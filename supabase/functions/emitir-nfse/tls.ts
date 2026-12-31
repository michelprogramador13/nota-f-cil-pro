// deno-lint-ignore-file no-explicit-any
// Cliente HTTPS (TLS 1.2, ECDHE-RSA + AES-GCM) com renegociação.
//
// Por que existe: a Sefin Nacional só pede o certificado do contribuinte DEPOIS de receber
// a requisição, por renegociação TLS 1.2. O fetch do Deno (rustls) não implementa renegociação,
// então Deno.createHttpClient({ cert, key }) nunca chega a apresentar o certificado.
import forge from "npm:node-forge@1.3.1";
import { RAIZES } from "./raizes.ts";

type Bytes = Uint8Array<ArrayBuffer>;

export interface Conexao {
  read(p: Uint8Array): Promise<number | null>;
  write(p: Uint8Array): Promise<number>;
  close(): void;
}

export interface Identidade {
  cadeia: Uint8Array[];
  pkcs8: Uint8Array;
}

export interface Resposta {
  status: number;
  corpo: string;
}

const utf8 = new TextEncoder();
const CCS = 20, ALERTA = 21, HANDSHAKE = 22, DADOS = 23;

const juntar = (...p: Uint8Array[]): Bytes => {
  const r = new Uint8Array(p.reduce((n, x) => n + x.length, 0));
  let i = 0;
  for (const x of p) {
    r.set(x, i);
    i += x.length;
  }
  return r;
};
const int = (v: number, bytes: number): Bytes => {
  const r = new Uint8Array(bytes);
  for (let i = bytes - 1; i >= 0; i--) {
    r[i] = v & 255;
    v = Math.floor(v / 256);
  }
  return r;
};
const lerInt = (b: Uint8Array, i: number, n: number) => {
  let v = 0;
  for (let k = 0; k < n; k++) v = v * 256 + b[i + k];
  return v;
};
const vetor = (n: number, b: Uint8Array) => juntar(int(b.length, n), b);
const igual = (a: Uint8Array, b: Uint8Array) => {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
};
const binario = (b: Uint8Array) => {
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return s;
};

/** Leitor com verificação de limites. */
class Leitor {
  i = 0;
  constructor(private b: Uint8Array) {}
  get resta() {
    return this.b.length - this.i;
  }
  bytes(n: number): Bytes {
    if (n > this.resta) throw new Error("mensagem TLS truncada");
    const r = this.b.slice(this.i, this.i + n);
    this.i += n;
    return r;
  }
  int(n: number) {
    return lerInt(this.bytes(n), 0, n);
  }
  vetor(n: number) {
    return this.bytes(this.int(n));
  }
}

async function hmac(hash: string, chave: Uint8Array, dados: Uint8Array) {
  const k = await crypto.subtle.importKey("raw", chave as Bytes, { name: "HMAC", hash }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, dados as Bytes));
}

async function prf(hash: string, segredo: Uint8Array, rotulo: string, semente: Uint8Array, n: number) {
  const s = juntar(utf8.encode(rotulo), semente);
  let a: Uint8Array = s;
  let r: Bytes = new Uint8Array();
  while (r.length < n) {
    a = await hmac(hash, segredo, a);
    r = juntar(r, await hmac(hash, segredo, juntar(a, s)));
  }
  return r.slice(0, n);
}

/** AES-GCM de um sentido da conexão. */
class Cifra {
  private seq = 0;
  private constructor(private chave: CryptoKey, private iv: Uint8Array) {}

  static async criar(chave: Uint8Array, iv: Uint8Array) {
    return new Cifra(
      await crypto.subtle.importKey("raw", chave as Bytes, "AES-GCM", false, ["encrypt", "decrypt"]),
      iv,
    );
  }
  private params(tipo: number, explicito: Uint8Array, tamanho: number) {
    const additionalData = juntar(int(this.seq++, 8), new Uint8Array([tipo, 3, 3]), int(tamanho, 2));
    return { name: "AES-GCM", iv: juntar(this.iv, explicito), additionalData, tagLength: 128 };
  }
  async cifrar(tipo: number, dados: Uint8Array) {
    const explicito = int(this.seq, 8);
    const c = await crypto.subtle.encrypt(this.params(tipo, explicito, dados.length), this.chave, dados as Bytes);
    return juntar(explicito, new Uint8Array(c));
  }
  async decifrar(tipo: number, dados: Uint8Array) {
    if (dados.length < 24) throw new Error("registro TLS inválido");
    const p = this.params(tipo, dados.slice(0, 8), dados.length - 24);
    return new Uint8Array(await crypto.subtle.decrypt(p, this.chave, dados.slice(8) as Bytes));
  }
}

const nomeConfere = (padrao: string, host: string) => {
  padrao = padrao.toLowerCase();
  if (!padrao.startsWith("*.")) return padrao === host;
  return host.slice(host.indexOf(".")) === padrao.slice(1);
};

/** Valida nome, validade e cadeia até uma raiz conhecida. Devolve a chave pública do servidor (SPKI). */
export function validarServidor(ders: Uint8Array[], host: string, raizes: string[], agora = new Date()): Bytes {
  const ler = (bin: string) => forge.pki.certificateFromAsn1(forge.asn1.fromDer(bin)) as any;
  if (!ders.length) throw new Error("servidor não apresentou certificado");
  const cadeia = ders.map((d) => ler(binario(d)));

  const nomes: any[] = cadeia[0].getExtension("subjectAltName")?.altNames ?? [];
  if (!nomes.some((n) => n.type === 2 && nomeConfere(n.value, host))) {
    throw new Error("o certificado do servidor não corresponde a " + host);
  }
  const vigente = (c: any) => c.validity.notBefore <= agora && agora <= c.validity.notAfter;
  const assinou = (emissor: any, c: any) => {
    try {
      return emissor.subject.hash === c.issuer.hash && emissor.verify(c);
    } catch {
      return false;
    }
  };
  const ehAc = (c: any) => {
    const usos = c.getExtension("keyUsage");
    return Boolean(c.getExtension("basicConstraints")?.cA) && (!usos || Boolean(usos.keyCertSign));
  };

  let atual = cadeia[0];
  const usoTls = atual.getExtension("extKeyUsage");
  if (!vigente(atual) || (usoTls && !usoTls.serverAuth)) throw new Error("certificado do servidor fora da validade ou do uso");
  let confiavel = false;
  for (let nivel = 0; nivel < 6 && !confiavel; nivel++) {
    for (const raiz of raizes) {
      let r: any;
      try {
        r = ler(atob(raiz));
      } catch {
        continue;
      }
      if (vigente(r) && assinou(r, atual)) {
        confiavel = true;
        break;
      }
    }
    if (confiavel) break;
    const proximo = cadeia.find((c) => c !== atual && ehAc(c) && vigente(c) && assinou(c, atual));
    if (!proximo) break;
    // Respeita o limite de profundidade declarado pela autoridade intermediária.
    const limite = proximo.getExtension("basicConstraints")?.pathLenConstraint;
    if (typeof limite === "number" && nivel > limite) break;
    atual = proximo;
  }
  if (!confiavel) throw new Error("certificado do servidor não é emitido por uma autoridade confiável");

  const spki = forge.asn1.toDer(forge.pki.publicKeyToAsn1(cadeia[0].publicKey)).getBytes();
  return Uint8Array.from(spki, (c) => c.charCodeAt(0));
}

const HASH_ASSINATURA: Record<number, string> = { 0x0401: "SHA-256", 0x0501: "SHA-384", 0x0601: "SHA-512" };
const CURVAS: Record<number, { nome: string; bits: number }> = {
  23: { nome: "P-256", bits: 256 },
  24: { nome: "P-384", bits: 384 },
};

class ClienteTls {
  private entrada: Bytes = new Uint8Array();
  private mensagens: Bytes = new Uint8Array();
  private envio?: Cifra;
  private recebimento?: Cifra;
  private verificacao?: { cliente: Uint8Array; servidor: Uint8Array };
  private transcricao: Uint8Array[] = [];
  private dados: Uint8Array[] = [];
  private servidorInicial?: Uint8Array;

  constructor(
    private conn: Conexao,
    private host: string,
    private id: Identidade,
    private raizes: string[],
  ) {}

  private async exato(n: number): Promise<Bytes | null> {
    while (this.entrada.length < n) {
      const buf = new Uint8Array(16384);
      const lidos = await this.conn.read(buf);
      if (lidos === null) {
        if (this.entrada.length) throw new Error("conexão encerrada no meio de um registro");
        return null;
      }
      this.entrada = juntar(this.entrada, buf.subarray(0, lidos));
    }
    const r = this.entrada.slice(0, n);
    this.entrada = this.entrada.slice(n);
    return r;
  }

  private async registro(): Promise<{ tipo: number; corpo: Bytes } | null> {
    const cab = await this.exato(5);
    if (!cab) return null;
    const tamanho = lerInt(cab, 3, 2);
    if (cab[1] !== 3 || tamanho > 18432) throw new Error("registro TLS inválido");
    let corpo = await this.exato(tamanho);
    if (!corpo) throw new Error("conexão encerrada no meio de um registro");
    if (this.recebimento) corpo = await this.recebimento.decifrar(cab[0], corpo);
    if (cab[0] === ALERTA) {
      if (corpo[1] === 0) return null; // close_notify
      if (corpo[0] === 2) throw new Error(`o servidor recusou a conexão segura (alerta ${corpo[1]})`);
      return this.registro();
    }
    return { tipo: cab[0], corpo };
  }

  private async enviar(tipo: number, dados: Uint8Array) {
    for (let i = 0; i < dados.length; i += 16384) {
      const parte = dados.subarray(i, i + 16384);
      const corpo = this.envio ? await this.envio.cifrar(tipo, parte) : parte;
      const reg = juntar(new Uint8Array([tipo, 3, 3]), int(corpo.length, 2), corpo);
      for (let e = 0; e < reg.length;) e += await this.conn.write(reg.subarray(e));
    }
  }

  private async enviarMensagem(tipo: number, corpo: Uint8Array) {
    const m = juntar(new Uint8Array([tipo]), vetor(3, corpo));
    this.transcricao.push(m);
    await this.enviar(HANDSHAKE, m);
  }

  /** Extrai uma mensagem de handshake completa do que já chegou. */
  private proxima(): { tipo: number; corpo: Bytes; bruto: Bytes } | null {
    if (this.mensagens.length < 4) return null;
    const n = 4 + lerInt(this.mensagens, 1, 3);
    if (n > 262144) throw new Error("mensagem TLS grande demais");
    if (this.mensagens.length < n) return null;
    const bruto = this.mensagens.slice(0, n);
    this.mensagens = this.mensagens.slice(n);
    return { tipo: bruto[0], corpo: bruto.slice(4), bruto };
  }

  private async mensagem(registrar = true) {
    for (;;) {
      const m = this.proxima();
      if (m) {
        if (m.tipo === 0) continue; // HelloRequest repetido
        if (registrar) this.transcricao.push(m.bruto);
        return m;
      }
      const r = await this.registro();
      if (!r) throw new Error("conexão encerrada durante a negociação segura");
      if (r.tipo === HANDSHAKE) this.mensagens = juntar(this.mensagens, r.corpo);
      else if (r.tipo === DADOS && this.verificacao) this.dados.push(r.corpo);
      else throw new Error("mensagem TLS inesperada");
    }
  }

  async negociar() {
    this.transcricao = [];
    const anterior = this.verificacao;
    const aleatorioC = crypto.getRandomValues(new Uint8Array(32));
    const ext = (tipo: number, corpo: Uint8Array) => juntar(int(tipo, 2), vetor(2, corpo));
    const extensoes = juntar(
      ext(0, vetor(2, juntar(new Uint8Array([0]), vetor(2, utf8.encode(this.host))))),
      ext(10, vetor(2, new Uint8Array([0, 24, 0, 23]))),
      ext(11, vetor(1, new Uint8Array([0]))),
      ext(13, vetor(2, new Uint8Array([4, 1, 5, 1, 6, 1]))),
      ext(23, new Uint8Array()),
      ext(0xff01, vetor(1, anterior?.cliente ?? new Uint8Array())),
    );
    await this.enviarMensagem(1, juntar(
      new Uint8Array([3, 3]), aleatorioC, new Uint8Array([0]),
      vetor(2, new Uint8Array([0xc0, 0x30, 0xc0, 0x2f])), new Uint8Array([1, 0]), vetor(2, extensoes),
    ));

    const ola = await this.mensagem();
    if (ola.tipo !== 2) throw new Error("resposta TLS inesperada");
    const l = new Leitor(ola.corpo);
    if (l.int(2) !== 0x0303) throw new Error("o servidor não aceitou TLS 1.2");
    const aleatorioS = l.bytes(32);
    l.vetor(1);
    const suite = l.int(2);
    if (suite !== 0xc030 && suite !== 0xc02f) throw new Error("cifra TLS não suportada");
    if (l.int(1) !== 0) throw new Error("compressão TLS não suportada");
    const hash = suite === 0xc030 ? "SHA-384" : "SHA-256";
    const tamChave = suite === 0xc030 ? 32 : 16;
    let mestreEstendido = false, renegociacao: Uint8Array | undefined;
    if (l.resta) {
      const e = new Leitor(l.vetor(2));
      while (e.resta) {
        const tipo = e.int(2), corpo = e.vetor(2);
        if (tipo === 23) mestreEstendido = true;
        if (tipo === 0xff01) renegociacao = new Leitor(corpo).vetor(1);
      }
    }
    // RFC 5746: amarra a renegociação à conexão original.
    const esperado = anterior ? juntar(anterior.cliente, anterior.servidor) : new Uint8Array();
    if (!renegociacao || !igual(renegociacao, esperado)) throw new Error("o servidor não oferece renegociação segura");

    let m = await this.mensagem();
    if (m.tipo !== 11) throw new Error("certificado do servidor ausente");
    const lista = new Leitor(new Leitor(m.corpo).vetor(3));
    const certs: Uint8Array[] = [];
    while (lista.resta) certs.push(lista.vetor(3));
    const spki = validarServidor(certs, this.host, this.raizes);
    if (this.servidorInicial && !igual(this.servidorInicial, certs[0])) throw new Error("o servidor trocou de certificado");
    this.servidorInicial = certs[0];

    m = await this.mensagem();
    if (m.tipo === 22) m = await this.mensagem(); // CertificateStatus
    if (m.tipo !== 12) throw new Error("troca de chaves TLS ausente");
    const k = new Leitor(m.corpo);
    if (k.int(1) !== 3) throw new Error("curva TLS não suportada");
    const curva = CURVAS[k.int(2)];
    const pontoS = k.vetor(1);
    const assinado = m.corpo.slice(0, k.i);
    const hashS = HASH_ASSINATURA[k.int(2)];
    const assinaturaS = k.vetor(2);
    if (!curva || !hashS) throw new Error("parâmetros TLS não suportados");
    const RSA = "RSASSA-PKCS1-v1_5";
    const pubS = await crypto.subtle.importKey("spki", spki, { name: RSA, hash: hashS }, false, ["verify"]);
    if (!await crypto.subtle.verify(RSA, pubS, assinaturaS, juntar(aleatorioC, aleatorioS, assinado))) {
      throw new Error("assinatura do servidor inválida");
    }

    let algoritmos: number[] | undefined;
    m = await this.mensagem();
    if (m.tipo === 13) {
      const p = new Leitor(m.corpo);
      p.vetor(1);
      const a = new Leitor(p.vetor(2));
      algoritmos = [];
      while (a.resta) algoritmos.push(a.int(2));
      m = await this.mensagem();
    }
    if (m.tipo !== 14) throw new Error("negociação TLS incompleta");

    if (algoritmos) {
      await this.enviarMensagem(11, vetor(3, juntar(...this.id.cadeia.map((c) => vetor(3, c)))));
    }
    const ec = { name: "ECDH", namedCurve: curva.nome };
    const par = await crypto.subtle.generateKey(ec, false, ["deriveBits"]) as CryptoKeyPair;
    const pontoC = new Uint8Array(await crypto.subtle.exportKey("raw", par.publicKey));
    const pub = await crypto.subtle.importKey("raw", pontoS, ec, false, []);
    const pre = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: pub }, par.privateKey, curva.bits));
    await this.enviarMensagem(16, vetor(1, pontoC));

    const resumo = async () => new Uint8Array(await crypto.subtle.digest(hash, juntar(...this.transcricao)));
    const mestre = mestreEstendido
      ? await prf(hash, pre, "extended master secret", await resumo(), 48)
      : await prf(hash, pre, "master secret", juntar(aleatorioC, aleatorioS), 48);

    if (algoritmos) {
      const alg = [0x0401, 0x0501, 0x0601].find((a) => algoritmos!.includes(a));
      if (!alg) throw new Error("o servidor não aceita a assinatura do certificado");
      const priv = await crypto.subtle.importKey(
        "pkcs8", this.id.pkcs8 as Bytes, { name: RSA, hash: HASH_ASSINATURA[alg] }, false, ["sign"],
      );
      const prova = new Uint8Array(await crypto.subtle.sign(RSA, priv, juntar(...this.transcricao)));
      await this.enviarMensagem(15, juntar(int(alg, 2), vetor(2, prova)));
    }

    const bloco = new Leitor(await prf(hash, mestre, "key expansion", juntar(aleatorioS, aleatorioC), 2 * tamChave + 8));
    const chaveC = bloco.bytes(tamChave), chaveS = bloco.bytes(tamChave), ivC = bloco.bytes(4), ivS = bloco.bytes(4);

    await this.enviar(CCS, new Uint8Array([1]));
    this.envio = await Cifra.criar(chaveC, ivC);
    const fimC = await prf(hash, mestre, "client finished", await resumo(), 12);
    await this.enviarMensagem(20, fimC);

    for (;;) {
      const r = await this.registro();
      if (!r) throw new Error("conexão encerrada durante a negociação segura");
      if (r.tipo === CCS) break;
      if (r.tipo === DADOS && anterior) this.dados.push(r.corpo);
      else if (r.tipo === HANDSHAKE) this.mensagens = juntar(this.mensagens, r.corpo);
      else throw new Error("mensagem TLS inesperada");
    }
    // Só um ticket de sessão poderia chegar aqui, e ele não foi pedido.
    if (this.mensagens.length) throw new Error("mensagem TLS inesperada");
    this.recebimento = await Cifra.criar(chaveS, ivS);
    const fimS = await prf(hash, mestre, "server finished", await resumo(), 12);
    const fim = await this.mensagem(false);
    if (fim.tipo !== 20 || !igual(fim.corpo, fimS)) throw new Error("negociação TLS adulterada");
    this.verificacao = { cliente: fimC, servidor: fimS };
  }

  enviarDados(d: Uint8Array) {
    return this.enviar(DADOS, d);
  }

  async ler(): Promise<Uint8Array | null> {
    for (;;) {
      const pronto = this.dados.shift();
      if (pronto) return pronto;
      const r = await this.registro();
      if (!r) return null;
      if (r.tipo === DADOS) return r.corpo;
      if (r.tipo !== HANDSHAKE) throw new Error("mensagem TLS inesperada");
      this.mensagens = juntar(this.mensagens, r.corpo);
      // HelloRequest (tipo 0): o servidor quer o certificado do contribuinte.
      if (this.mensagens.length >= 4) {
        if (this.mensagens[0] !== 0 || lerInt(this.mensagens, 1, 3) !== 0) throw new Error("mensagem TLS inesperada");
        this.mensagens = this.mensagens.slice(4);
        await this.negociar();
      }
    }
  }
}

/** Interpreta a resposta HTTP/1.1; devolve null enquanto ela estiver incompleta. */
export function lerHttp(b: Uint8Array, fim: boolean): Resposta | null {
  let sep = -1;
  for (let i = 0; i + 3 < b.length; i++) {
    if (b[i] === 13 && b[i + 1] === 10 && b[i + 2] === 13 && b[i + 3] === 10) {
      sep = i;
      break;
    }
  }
  if (sep < 0) return null;
  const linhas = binario(b.subarray(0, sep)).split("\r\n");
  const status = Number(linhas[0].split(" ")[1]);
  if (status === 100) return lerHttp(b.subarray(sep + 4), fim);
  const cab = new Map(linhas.slice(1).map((x) => {
    const p = x.indexOf(":");
    return [x.slice(0, p).trim().toLowerCase(), x.slice(p + 1).trim()] as [string, string];
  }));
  const resto = b.subarray(sep + 4);
  const texto = (x: Uint8Array) => new TextDecoder().decode(x);

  if (cab.get("transfer-encoding")?.toLowerCase().includes("chunked")) {
    const partes: Uint8Array[] = [];
    let i = 0;
    for (;;) {
      let f = i;
      while (f + 1 < resto.length && !(resto[f] === 13 && resto[f + 1] === 10)) f++;
      if (f + 1 >= resto.length) return null;
      const n = parseInt(binario(resto.subarray(i, f)), 16);
      if (Number.isNaN(n)) throw new Error("resposta HTTP inválida");
      if (n === 0) return { status, corpo: texto(juntar(...partes)) };
      if (f + 2 + n + 2 > resto.length) return null;
      partes.push(resto.subarray(f + 2, f + 2 + n));
      i = f + 2 + n + 2;
    }
  }
  const tamanho = cab.get("content-length");
  if (tamanho !== undefined) {
    return resto.length >= Number(tamanho) ? { status, corpo: texto(resto.subarray(0, Number(tamanho))) } : null;
  }
  return fim ? { status, corpo: texto(resto) } : null;
}

export async function requisitar(
  conn: Conexao,
  url: URL,
  id: Identidade,
  opcoes: { metodo: "GET" | "POST"; corpo?: string; raizes?: string[]; aoEnviar?: () => void },
): Promise<Resposta> {
  const tls = new ClienteTls(conn, url.hostname, id, opcoes.raizes ?? RAIZES);
  await tls.negociar();
  const corpo = utf8.encode(opcoes.corpo ?? "");
  const cabecalho = `${opcoes.metodo} ${url.pathname} HTTP/1.1\r\nHost: ${url.host}\r\nAccept: application/json\r\n` +
    (opcoes.corpo ? `Content-Type: application/json\r\nContent-Length: ${corpo.length}\r\n` : "") +
    `Connection: close\r\n\r\n`;
  opcoes.aoEnviar?.();
  await tls.enviarDados(juntar(utf8.encode(cabecalho), corpo));

  const partes: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const p = await tls.ler();
    if (p) {
      partes.push(p);
      total += p.length;
      if (total > 5_000_000) throw new Error("resposta grande demais");
    }
    const r = lerHttp(juntar(...partes), p === null);
    if (r) return r;
    if (p === null) throw new Error("o servidor encerrou a conexão sem responder");
  }
}
