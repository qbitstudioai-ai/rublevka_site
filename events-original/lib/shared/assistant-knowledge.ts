export const ASSISTANT_KNOWLEDGE_LIMIT = 20_000;
export const ASSISTANT_KNOWLEDGE_LABEL = "Дополнительная информация для ИИ-ассистента";
export const ASSISTANT_KNOWLEDGE_HINT =
  "Укажите подробности, особенности, атмосферу, рекомендации и ответы на возможные вопросы гостей. Информация не отображается на публичных страницах, но может использоваться ИИ-ассистентом в ответах. Не вводите персональные данные, пароли и конфиденциальную информацию";

export function normalizeAssistantKnowledge(value: string) {
  return value.replace(/\r\n?/g, "\n");
}
