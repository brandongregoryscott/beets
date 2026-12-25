import {
    CloseButton,
    createToaster,
    Portal,
    Toast,
    Toaster,
} from "@chakra-ui/react";

const toaster = createToaster({ placement: "top-end" });

function AppToaster() {
    return (
        <Portal>
            <Toaster
                toaster={toaster}
                width="min(22rem, calc(100dvw - 2rem - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px)))">
                {(toast) => (
                    <Toast.Root>
                        <Toast.Indicator />
                        <Toast.Title>{toast.title}</Toast.Title>
                        <Toast.CloseTrigger asChild={true} unstyled={true}>
                            <CloseButton size="2xs" variant="ghost" />
                        </Toast.CloseTrigger>
                    </Toast.Root>
                )}
            </Toaster>
        </Portal>
    );
}

export { AppToaster, toaster };
