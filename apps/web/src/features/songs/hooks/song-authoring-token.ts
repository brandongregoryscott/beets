import type { Dispatch, SetStateAction } from "react";
import { createContext } from "react";

const SongAuthoringToken = createContext<{
    setToken: Dispatch<SetStateAction<string>>;
    token: string;
}>({ setToken: () => {}, token: "" });

export { SongAuthoringToken };
