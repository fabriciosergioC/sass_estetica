/**
 * Catálogo do formulário de anamnese.
 *
 * As perguntas moram aqui para o formulário, o gerador de alertas e a impressão usarem
 * exatamente os mesmos rótulos e chaves. Trocar o texto de uma pergunta não invalida
 * fichas antigas: o JSON guarda a chave, nunca o texto.
 */

export type AlertLevel = "INFO" | "ATTENTION" | "EVALUATION";

export type Question = {
  key: string;
  label: string;
  /** Nível do alerta quando a resposta é "Sim". */
  level?: AlertLevel;
};

export const HEALTH_QUESTIONS: Question[] = [
  { key: "diabetes", label: "Possui diabetes?", level: "EVALUATION" },
  { key: "hipertensao", label: "Possui hipertensão?", level: "ATTENTION" },
  { key: "cardiaco", label: "Possui problemas cardíacos?", level: "EVALUATION" },
  { key: "circulatorio", label: "Possui problemas circulatórios?", level: "ATTENTION" },
  { key: "autoimune", label: "Possui doenças autoimunes?", level: "EVALUATION" },
  { key: "epilepsia", label: "Possui epilepsia?", level: "EVALUATION" },
  { key: "coagulacao", label: "Possui problemas de coagulação?", level: "EVALUATION" },
  { key: "dermatologico", label: "Possui doenças dermatológicas?", level: "ATTENTION" },
  { key: "renal", label: "Possui doenças renais?", level: "ATTENTION" },
  { key: "hepatico", label: "Possui doenças hepáticas?", level: "ATTENTION" },
  { key: "cancer", label: "Possui histórico de câncer?", level: "EVALUATION" },
  { key: "outra_condicao", label: "Possui alguma outra condição médica?", level: "ATTENTION" },
  { key: "tratamento_medico", label: "Está realizando algum tratamento médico atualmente?", level: "ATTENTION" },
];

export const MEDICATION_QUESTIONS: Question[] = [
  { key: "usa_medicamentos", label: "Faz uso de medicamentos?", level: "INFO" },
  { key: "anticoagulante", label: "Utiliza anticoagulantes?", level: "EVALUATION" },
  { key: "corticoide", label: "Utiliza corticoides?", level: "ATTENTION" },
  { key: "isotretinoina", label: "Utiliza isotretinoína ou utilizou recentemente?", level: "EVALUATION" },
];

export const ALLERGY_QUESTIONS: Question[] = [
  { key: "medicamento", label: "Possui alergia a medicamentos?", level: "EVALUATION" },
  { key: "cosmetico", label: "Possui alergia a cosméticos?", level: "ATTENTION" },
  { key: "anestesico", label: "Possui alergia a anestésicos?", level: "EVALUATION" },
  { key: "latex", label: "Possui alergia a látex?", level: "ATTENTION" },
  { key: "alimentar", label: "Possui alergias alimentares relevantes?", level: "ATTENTION" },
  { key: "outras", label: "Possui outras alergias?", level: "ATTENTION" },
];

export const AESTHETIC_QUESTIONS: Question[] = [
  { key: "ja_realizou", label: "Já realizou procedimentos estéticos?", level: "INFO" },
  { key: "reacao_adversa", label: "Teve alguma reação adversa?", level: "EVALUATION" },
  { key: "cirurgia_plastica", label: "Já realizou cirurgia plástica?", level: "ATTENTION" },
  { key: "preenchimento", label: "Já realizou preenchimentos?", level: "ATTENTION" },
  { key: "toxina", label: "Já realizou aplicação de toxina botulínica?", level: "ATTENTION" },
  { key: "laser", label: "Já realizou tratamentos com laser?", level: "ATTENTION" },
  { key: "acompanhamento_derm", label: "Faz acompanhamento dermatológico?", level: "INFO" },
  { key: "produtos_derm", label: "Utiliza produtos dermatológicos?", level: "INFO" },
  { key: "acidos", label: "Utiliza ácidos?", level: "ATTENTION" },
  { key: "sensibilidade", label: "Possui histórico de sensibilidade aos procedimentos?", level: "ATTENTION" },
];

export const SPECIAL_QUESTIONS: Question[] = [
  { key: "gestante", label: "Está grávida?", level: "EVALUATION" },
  { key: "amamentando", label: "Está amamentando?", level: "EVALUATION" },
  { key: "possibilidade_gravidez", label: "Existe possibilidade de gravidez?", level: "EVALUATION" },
  { key: "infeccao_ativa", label: "Possui infecção ativa?", level: "EVALUATION" },
  { key: "feridas", label: "Possui feridas na região?", level: "EVALUATION" },
  { key: "febre", label: "Está com febre ou condição aguda?", level: "EVALUATION" },
  { key: "tratamento_medico", label: "Está realizando tratamento médico?", level: "ATTENTION" },
  { key: "condicao_interferencia", label: "Possui alguma condição que possa interferir no procedimento?", level: "EVALUATION" },
  { key: "contraindicacao_profissional", label: "Possui alguma contraindicação informada por profissional de saúde?", level: "EVALUATION" },
];

export const HABIT_FIELDS: Array<{ key: string; label: string; options: string[]; hint?: string }> = [
  { key: "exposicao_solar", label: "Exposição solar", options: ["Baixa", "Moderada", "Alta / diária"] },
  { key: "protetor_solar", label: "Utilização de protetor solar", options: ["Não", "Às vezes", "Diariamente"] },
  { key: "tabagismo", label: "Tabagismo", options: ["Não", "Ocasionalmente", "Sim"] },
  { key: "alcool", label: "Consumo de bebidas alcoólicas", options: ["Não", "Ocasionalmente", "Frequentemente"] },
  { key: "atividade_fisica", label: "Prática de atividade física", options: ["Não", "1 a 2x por semana", "3x ou mais por semana"] },
  { key: "agua", label: "Ingestão de água", options: ["Menos de 1L", "1 a 2L", "Mais de 2L"] },
  { key: "alimentacao", label: "Alimentação", options: ["Equilibrada", "Regular", "Irregular"] },
  { key: "sono", label: "Qualidade do sono", options: ["Boa", "Regular", "Ruim"] },
  { key: "rotina_pele", label: "Rotina de cuidados com a pele", options: ["Nenhuma", "Básica", "Completa"] },
];

export const SKIN_TYPES = ["Normal", "Seca", "Oleosa", "Mista", "Sensível"];

export const FITZPATRICK = [
  { value: "I", label: "I — muito clara" },
  { value: "II", label: "II — clara" },
  { value: "III", label: "III — morena clara" },
  { value: "IV", label: "IV — morena" },
  { value: "V", label: "V — morena escura" },
  { value: "VI", label: "VI — negra" },
];

export const SKIN_CONDITIONS = [
  "Acne",
  "Melasma",
  "Manchas",
  "Rosácea",
  "Cicatrizes",
  "Flacidez",
  "Rugas",
  "Linhas de expressão",
  "Sensibilidade",
  "Desidratação",
  "Poros dilatados",
  "Lesões",
  "Outras alterações",
];

export const GOAL_OPTIONS = [
  "Rejuvenescimento facial",
  "Clareamento de manchas",
  "Controle de acne",
  "Redução de rugas",
  "Firmeza da pele",
  "Redução de medidas",
  "Tratamento de celulite",
  "Melhora da textura",
  "Hidratação profunda",
  "Outro",
];

export const BODY_FIELDS: Array<{ key: string; label: string; options: string[] }> = [
  { key: "flacidez", label: "Presença de flacidez", options: ["Não", "Leve", "Moderada", "Intensa"] },
  { key: "celulite", label: "Presença de celulite", options: ["Não", "Leve", "Moderada", "Intensa"] },
  { key: "retencao_liquidos", label: "Retenção de líquidos", options: ["Não", "Sim"] },
  { key: "varizes", label: "Presença de varizes", options: ["Não", "Sim"] },
  { key: "sensibilidade", label: "Sensibilidade na região", options: ["Não", "Sim"] },
  { key: "cirurgia", label: "Histórico de cirurgia na região", options: ["Não", "Sim"] },
  { key: "circulatorias", label: "Alterações circulatórias", options: ["Não", "Sim"] },
];

export const STATUS_META: Record<string, { label: string; tone: "neutral" | "gold" | "green" | "red" | "blue" | "amber"; hint: string }> = {
  NOT_STARTED: { label: "Não preenchida", tone: "neutral", hint: "Ficha criada, ainda sem dados." },
  IN_PROGRESS: { label: "Em preenchimento", tone: "amber", hint: "Rascunho salvo, falta concluir." },
  PENDING_REVIEW: { label: "Pendente de avaliação", tone: "blue", hint: "Aguardando a avaliação do profissional." },
  PENDING_SIGNATURE: { label: "Aguardando assinatura", tone: "gold", hint: "Falta o termo de consentimento assinado." },
  COMPLETE: { label: "Completa", tone: "green", hint: "Ficha concluída e preservada no histórico." },
  NEEDS_REVIEW: { label: "Revisão necessária", tone: "red", hint: "Nova versão em revisão." },
};

export const ALERT_META: Record<AlertLevel, { label: string; tone: "blue" | "amber" | "red" }> = {
  INFO: { label: "Informação", tone: "blue" },
  ATTENTION: { label: "Atenção", tone: "amber" },
  EVALUATION: { label: "Necessita avaliação profissional", tone: "red" },
};

export const PHOTO_KINDS = [
  { value: "FRONT", label: "Frontal" },
  { value: "SIDE_RIGHT", label: "Lateral direita" },
  { value: "SIDE_LEFT", label: "Lateral esquerda" },
  { value: "REGION", label: "Região específica" },
  { value: "BEFORE", label: "Antes" },
  { value: "AFTER", label: "Depois" },
  { value: "OTHER", label: "Outra" },
];

export const DECISION_OPTIONS = [
  { value: "RELEASED", label: "Liberado com acompanhamento" },
  { value: "ADAPTED", label: "Procedimento adaptado" },
  { value: "REQUESTED_INFO", label: "Solicitada avaliação/laudo complementar" },
  { value: "SUSPENDED", label: "Procedimento suspenso" },
];
