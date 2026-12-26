import type { DialogRootProps } from "@chakra-ui/react";
import { Dialog } from "@chakra-ui/react";

type ConfirmationDialogProps = Omit<DialogRootProps, "role">;

function ConfirmationDialog(props: ConfirmationDialogProps) {
    return <Dialog.Root {...props} role="alertdialog" />;
}

export { ConfirmationDialog };
