// Monta a DPS no leiaute nacional 1.02 (NT SE/CGNFS-e 009).
// O XML já sai na forma canônica (C14N): sem tags autofechadas e só com & < > escapados,
// porque a assinatura é calculada sobre este texto exato.
import { MUNICIPIOS } from "./municipios.ts";

export const NS = "http://www.sped.fazenda.gov.br/nfse";

export type OpcaoSimples = "normal" | "mei" | "simples";

export interface Prestador {
  cnpj: string | null;
  inscricao_municipal: string | null;
  codigo_ibge_municipio: string | null;
  opcao_simples: string | null;
  percentual_simples: number | null;
}

export interface Nota {
  numero: number;
  tomador_doc: string;
  tomador_nome: string;
  tomador_email: string | null;
  tomador_telefone: string | null;
  tomador_inscricao_municipal: string | null;
  tomador_endereco: string | null;
  tomador_numero: string | null;
  tomador_complemento: string | null;
  tomador_bairro: string | null;
  tomador_cidade: string | null;
  tomador_uf: string | null;
  tomador_cep: string | null;
  servico_codigo: string | null;
  servico_nbs: string | null;
  servico_discriminacao: string;
  ibscbs_ind_op: string | null;
  ibscbs_class_trib: string | null;
  valor_servico: number;
  valor_deducoes: number | null;
  aliquota_iss: number | null;
  valor_iss: number | null;
  valor_pis: number | null;
  valor_cofins: number | null;
  valor_inss: number | null;
  valor_ir: number | null;
  iss_retido: boolean | null;
}

export class DadosInvalidos extends Error {}

const digitos = (v: string | null | undefined) => (v ?? "").replace(/\D/g, "");

// O leiaute aceita só caracteres Latin-1 imprimíveis.
const limpar = (v: string | null | undefined, max: number) =>
  (v ?? "")
    .normalize("NFC")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/[^ -~\u00A1-\u00FF]/g, "")
    .trim()
    .slice(0, max)
    .trim();

const escapar = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const tag = (nome: string, valor: string) => (valor ? `<${nome}>${escapar(valor)}</${nome}>` : "");

const dinheiro = (v: number) => v.toFixed(2);

export function codigoMunicipio(cidade: string, uf: string): string | undefined {
  const nome = cidade.normalize("NFD").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return MUNICIPIOS.get(uf.trim().toUpperCase() + nome);
}

function enderecoTomador(nota: Nota): string {
  const partes = [nota.tomador_endereco, nota.tomador_numero, nota.tomador_bairro, nota.tomador_cidade, nota.tomador_cep];
  if (!partes.some((p) => p?.trim())) return "";

  const cep = digitos(nota.tomador_cep);
  const logradouro = limpar(nota.tomador_endereco, 255);
  const numero = limpar(nota.tomador_numero, 60);
  const bairro = limpar(nota.tomador_bairro, 60);
  if (!logradouro || !numero || !bairro || !nota.tomador_cidade || !nota.tomador_uf || cep.length !== 8) {
    throw new DadosInvalidos("Endereço do tomador incompleto: informe endereço, número, bairro, cidade, UF e CEP.");
  }
  const municipio = codigoMunicipio(nota.tomador_cidade, nota.tomador_uf);
  if (!municipio) {
    throw new DadosInvalidos(`Cidade do tomador não encontrada: ${nota.tomador_cidade}/${nota.tomador_uf}. Confira o nome e a UF.`);
  }
  return `<end><endNac><cMun>${municipio}</cMun><CEP>${cep}</CEP></endNac>` +
    tag("xLgr", logradouro) + tag("nro", numero) +
    tag("xCpl", limpar(nota.tomador_complemento, 156)) + tag("xBairro", bairro) + `</end>`;
}

export function montarDps(
  prestador: Prestador,
  nota: Nota,
  ambiente: "homologacao" | "producao",
  agora: Date,
): { id: string; infDps: string } {
  const cnpj = digitos(prestador.cnpj);
  const municipio = digitos(prestador.codigo_ibge_municipio);
  if (cnpj.length !== 14) throw new DadosInvalidos("O CNPJ em Configurações deve ter 14 dígitos.");
  if (municipio.length !== 7) throw new DadosInvalidos("O Código IBGE em Configurações deve ter 7 dígitos.");

  const regime = prestador.opcao_simples as OpcaoSimples;
  if (!["normal", "mei", "simples"].includes(regime)) {
    throw new DadosInvalidos("Escolha a opção pelo Simples Nacional em Configurações antes de emitir.");
  }

  const documento = digitos(nota.tomador_doc);
  if (documento.length !== 11 && documento.length !== 14) {
    throw new DadosInvalidos("O CPF do tomador deve ter 11 dígitos, ou o CNPJ, 14.");
  }
  const servico = digitos(nota.servico_codigo);
  if (servico.length !== 6) {
    throw new DadosInvalidos("Informe o código do serviço com 6 dígitos, por exemplo 14.01.01.");
  }

  const valor = Number(nota.valor_servico);
  if (!(valor > 0)) throw new DadosInvalidos("O valor do serviço deve ser maior que zero.");
  const descricao = limpar(nota.servico_discriminacao, 2000);
  const nome = limpar(nota.tomador_nome, 300);
  if (!descricao || !nome) throw new DadosInvalidos("Informe o nome do tomador e a discriminação do serviço.");

  const pis = Number(nota.valor_pis ?? 0);
  const cofins = Number(nota.valor_cofins ?? 0);
  const inss = Number(nota.valor_inss ?? 0);
  const ir = Number(nota.valor_ir ?? 0);
  const deducoes = Number(nota.valor_deducoes ?? 0);
  const iss = Number(nota.valor_iss ?? 0);
  const retido = Boolean(nota.iss_retido);

  if (regime === "mei" && (retido || deducoes > 0 || pis > 0 || cofins > 0 || inss > 0 || ir > 0)) {
    throw new DadosInvalidos("MEI não pode informar deduções, retenção de ISS nem retenções federais.");
  }

  const endereco = enderecoTomador(nota);
  if (retido && !endereco) {
    throw new DadosInvalidos("Com ISS retido, o endereço completo do tomador é obrigatório.");
  }

  // Tipo de inscrição federal no identificador: 1 = CPF, 2 = CNPJ.
  const serie = "00001";
  const id = `DPS${municipio}2${cnpj}${serie}${String(nota.numero).padStart(15, "0")}`;

  // Horário de Brasília, com 1 minuto de folga: a data não pode ficar à frente do servidor do governo.
  const local = new Date(agora.getTime() - 3 * 3600_000 - 60_000).toISOString();

  // Com o convênio municipal ativo, a alíquota só é aceita para ME/EPP com ISS retido.
  let aliquota = "";
  if (regime === "simples" && retido) {
    const p = Number(nota.aliquota_iss ?? 0);
    if (p < 1.8 || p > 5) throw new DadosInvalidos("Com ISS retido no Simples Nacional, a alíquota deve ficar entre 1,80% e 5%.");
    aliquota = dinheiro(p);
  }

  let federais = "";
  if (pis > 0 || cofins > 0) {
    // 4 = PIS e COFINS retidos; 5 = só PIS; 6 = só COFINS. vRetCSLL leva a soma das contribuições retidas.
    const tipo = pis > 0 && cofins > 0 ? "4" : pis > 0 ? "5" : "6";
    federais += `<piscofins><CST>01</CST><tpRetPisCofins>${tipo}</tpRetPisCofins></piscofins>`;
  }
  if (inss > 0) federais += tag("vRetCP", dinheiro(inss));
  if (ir > 0) federais += tag("vRetIRRF", dinheiro(ir));
  if (pis + cofins > 0) federais += tag("vRetCSLL", dinheiro(pis + cofins));

  let totais: string;
  if (regime === "mei") {
    totais = "<indTotTrib>0</indTotTrib>";
  } else if (regime === "simples") {
    if (prestador.percentual_simples == null) {
      throw new DadosInvalidos("Informe o percentual de tributos do Simples Nacional em Configurações.");
    }
    totais = tag("pTotTribSN", dinheiro(Number(prestador.percentual_simples)));
  } else {
    totais = `<vTotTrib>${tag("vTotTribFed", dinheiro(pis + cofins))}${tag("vTotTribEst", "0.00")}${tag("vTotTribMun", dinheiro(iss))}</vTotTrib>`;
  }

  const nbs = digitos(nota.servico_nbs);
  const indOp = digitos(nota.ibscbs_ind_op);
  const classTrib = digitos(nota.ibscbs_class_trib);
  let ibscbs = "";
  if (nbs || indOp || classTrib) {
    if (nbs.length !== 9 || indOp.length !== 6 || classTrib.length !== 6) {
      throw new DadosInvalidos("Para informar IBS/CBS, preencha os três códigos: NBS (9 dígitos), indicador da operação (6) e classificação tributária (6).");
    }
    const cst = classTrib.slice(0, 3);
    const semTributacao = ["400", "410", "820"].includes(cst);
    ibscbs = "<IBSCBS>" + (semTributacao ? "" : tag("cIndOp", indOp)) +
      `<valores><trib><CST>${cst}</CST><cClassTrib>${classTrib}</cClassTrib>` +
      (semTributacao ? "" : "<gIBSCBS></gIBSCBS>") + "</trib></valores></IBSCBS>";
  }

  const telefone = digitos(nota.tomador_telefone);
  // Nome e endereço do prestador não vão: o governo rejeita quando ele próprio é o emitente (E0121/E0128).
  const infDps = `<infDPS xmlns="${NS}" Id="${id}">` +
    `<tpAmb>${ambiente === "producao" ? "1" : "2"}</tpAmb>` +
    `<dhEmi>${local.slice(0, 19)}-03:00</dhEmi>` +
    `<verAplic>NotaFacil1.0</verAplic>` +
    `<serie>${serie}</serie><nDPS>${nota.numero}</nDPS>` +
    `<dCompet>${local.slice(0, 10)}</dCompet>` +
    `<tpEmit>1</tpEmit><finNFSe>0</finNFSe><cLocEmi>${municipio}</cLocEmi>` +
    `<prest><CNPJ>${cnpj}</CNPJ>` + tag("IM", limpar(prestador.inscricao_municipal, 15)) +
    `<regTrib><opSimpNac>${{ normal: "1", mei: "2", simples: "3" }[regime]}</opSimpNac>` +
    (regime === "simples" ? "<regApTribSN>1</regApTribSN>" : "") +
    `<regEspTrib>0</regEspTrib></regTrib></prest>` +
    `<toma>` + (documento.length === 14 ? tag("CNPJ", documento) : tag("CPF", documento)) +
    tag("IM", limpar(nota.tomador_inscricao_municipal, 15)) + tag("xNome", nome) + endereco +
    (telefone.length >= 6 && telefone.length <= 20 ? tag("fone", telefone) : "") +
    tag("email", limpar(nota.tomador_email, 80)) + `</toma>` +
    `<indDest>0</indDest>` +
    `<serv><locPrest><cLocPrestacao>${municipio}</cLocPrestacao></locPrest>` +
    `<cServ><cTribNac>${servico}</cTribNac>` + tag("cNBS", nbs) + tag("xDescServ", descricao) + `</cServ></serv>` +
    `<valores><vServPrest><vServ>${dinheiro(valor)}</vServ></vServPrest>` +
    (deducoes > 0 ? `<vAjusteBC><vAjusteBCISSQN>${dinheiro(deducoes)}</vAjusteBCISSQN></vAjusteBC>` : "") +
    `<trib><tribMun><tribISSQN>1</tribISSQN><tpRetISSQN>${retido ? "2" : "1"}</tpRetISSQN>` + tag("pAliq", aliquota) + `</tribMun>` +
    (federais ? `<tribFed>${federais}</tribFed>` : "") +
    `<totTrib>${totais}</totTrib></trib></valores>` + ibscbs + `</infDPS>`;

  return { id, infDps };
}
