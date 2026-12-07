import assert from "node:assert/strict";
import test from "node:test";
import { partialUpdateSchema } from "./partial-update-schema.js";
import { insertChatSettingsSchema } from "./schema/chat.js";

test("editing the assistant name preserves omitted chat configuration", () => {
  const settings = {
    enabled: true,
    agentName: "Existing assistant",
    welcomeMessage: "Welcome to our company",
    systemPrompt: "Use our approved company instructions",
    defaultLanguage: "pt",
  };
  const patch = partialUpdateSchema(insertChatSettingsSchema).parse({ agentName: "New assistant" });
  assert.deepEqual({ ...settings, ...patch }, { ...settings, agentName: "New assistant" });
  assert.deepEqual(partialUpdateSchema(insertChatSettingsSchema).parse({ enabled: false }), { enabled: false });
  assert.equal(partialUpdateSchema(insertChatSettingsSchema).safeParse({ enabled: "false" }).success, false);
  assert.equal(insertChatSettingsSchema.parse({}).enabled, false);
});
