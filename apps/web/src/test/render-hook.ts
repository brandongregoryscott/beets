import type { ComponentType, ReactNode } from "react";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

/** Mount effects and state with React itself; each test owns its root. */
async function renderHook<Props, Result>(
    hook: (props: Props) => Result,
    props: NoInfer<Props>,
    wrapper?: ComponentType<{ children?: ReactNode }>
) {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

    const container = document.createElement("div");
    const root = createRoot(container);
    let result: Result;

    type ProbeProps = { value: Props };

    function Probe(parameter: ProbeProps) {
        const { value } = parameter;

        result = hook(value);

        return null;
    }

    const render = async (value: Props) => {
        await act(async () => {
            const probe = createElement(Probe, { value });

            root.render(
                wrapper == null ? probe : createElement(wrapper, {}, probe)
            );
        });
    };

    await render(props);

    return {
        get current() {
            return result;
        },
        rerender: render,
        unmount: async () => {
            await act(async () => {
                root.unmount();
            });
        },
    };
}

export { renderHook };
