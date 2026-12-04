import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { resetUiSettings, saveUiSettings, uiSettingsSchema } from "@/server/services/ui-settings";

export const PUT = route(async (req) => saveUiSettings(await requireAdmin(), await jsonBody(req, uiSettingsSchema)));
export const DELETE = route(async () => resetUiSettings(await requireAdmin()));
