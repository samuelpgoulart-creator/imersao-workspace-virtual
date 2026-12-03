import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { enterAsGuest } from "./guest.server";

export const guestEnter = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ token: z.string().min(16).max(200), name: z.string().trim().min(2).max(40) }).parse(d),
  )
  .handler(({ data }) => enterAsGuest(data.token, data.name));
