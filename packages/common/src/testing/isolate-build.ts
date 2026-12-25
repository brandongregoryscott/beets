import { cloneDeep } from "lodash-es";

/** Fishery assigns array overrides by reference. Give each build its own data. */
function isolateBuild<T extends object>(value: T): void {
    Object.assign(value, cloneDeep(value));
}

export { isolateBuild };
