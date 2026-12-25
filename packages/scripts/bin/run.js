#!/usr/bin/env node

import { execute } from "@oclif/core";
import { loadEnvFile } from "node:process";

const hasEnvFile = process.execArgv.some((arg) =>
    /^--env-file(?:-if-exists)?(?:=|$)/.test(arg)
);

if (!hasEnvFile) {
    try {
        loadEnvFile(new URL("../.env.local", import.meta.url));
    } catch (error) {
        if (error.code !== "ENOENT") {
            throw error;
        }
    }
}

await execute({ dir: import.meta.url });
