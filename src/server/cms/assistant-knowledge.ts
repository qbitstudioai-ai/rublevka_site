import { z } from "zod";
import { ASSISTANT_KNOWLEDGE_LIMIT, normalizeAssistantKnowledge } from "../../../events-original/lib/shared/assistant-knowledge";

export const assistantKnowledge = z.string().transform(normalizeAssistantKnowledge)
  .pipe(z.string().max(ASSISTANT_KNOWLEDGE_LIMIT)).transform((value) => value.trim()).optional();
