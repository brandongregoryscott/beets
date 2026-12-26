import type { Song } from "@beets/common";
import { SongDocument } from "@beets/common";
import {
    Button,
    Dialog,
    Field,
    Portal,
    Stack,
    Textarea,
} from "@chakra-ui/react";
import { isEmpty } from "lodash-es";
import { useState } from "react";
import { ConfirmationDialog } from "@/components/confirmation-dialog";
import { ErrorMessage } from "@/components/error-message";

type SongImportDialogProps = {
    dirty: boolean;
    onImport: (song: Song) => void;
};

function SongImportDialog(props: SongImportDialogProps) {
    const { dirty, onImport } = props;
    const [open, setOpen] = useState(false);
    const [error, setError] = useState("");
    const [json, setJson] = useState("");
    const [pendingSong, setPendingSong] = useState<Song>();

    function importSong(song: Song) {
        onImport(song);
        setPendingSong(undefined);
        setJson("");
        setError("");
        setOpen(false);
    }

    function handleImport() {
        let song: Song;

        try {
            song = SongDocument.parse(JSON.parse(json));
        } catch (failure) {
            setError(String(failure));

            return;
        }

        if (dirty) {
            setPendingSong(song);
        } else {
            importSong(song);
        }
    }

    function handleImportDialogOpenChange(details: Dialog.OpenChangeDetails) {
        setOpen(details.open);
        setError("");
    }

    function handleJsonChange(event: React.ChangeEvent<HTMLTextAreaElement>) {
        setJson(event.target.value);
        setError("");
    }

    function handleConfirmationOpenChange(details: Dialog.OpenChangeDetails) {
        if (!details.open) {
            setPendingSong(undefined);
        }
    }

    function handleConfirmImport() {
        if (pendingSong != null) {
            importSong(pendingSong);
        }
    }

    return (
        <Dialog.Root
            lazyMount={true}
            onOpenChange={handleImportDialogOpenChange}
            open={open}
            unmountOnExit={true}>
            <Dialog.Trigger asChild={true}>
                <Button size="sm">Import JSON</Button>
            </Dialog.Trigger>
            <Portal>
                <Dialog.Backdrop />
                <Dialog.Positioner>
                    <Dialog.Content>
                        <Dialog.Header>
                            <Dialog.Title>Import JSON</Dialog.Title>
                            <Dialog.Description>
                                Paste a generated song to open it in the editor.
                            </Dialog.Description>
                        </Dialog.Header>
                        <Dialog.Body>
                            <Stack gap="4">
                                <Field.Root invalid={!isEmpty(error)}>
                                    <Field.Label>
                                        Generated Song JSON
                                    </Field.Label>
                                    <Textarea
                                        aria-label="Generated Song JSON"
                                        minHeight="140px"
                                        onChange={handleJsonChange}
                                        spellCheck={false}
                                        value={json}
                                    />
                                </Field.Root>
                                {!isEmpty(error) && (
                                    <ErrorMessage message={error} />
                                )}
                            </Stack>
                        </Dialog.Body>
                        <Dialog.Footer>
                            <Dialog.CloseTrigger
                                asChild={true}
                                position="static">
                                <Button size="sm">Cancel</Button>
                            </Dialog.CloseTrigger>
                            <Button
                                onClick={handleImport}
                                size="sm"
                                variant="solid">
                                Import JSON
                            </Button>
                        </Dialog.Footer>
                    </Dialog.Content>
                </Dialog.Positioner>
            </Portal>
            <ConfirmationDialog
                lazyMount={true}
                onOpenChange={handleConfirmationOpenChange}
                open={pendingSong != null}
                unmountOnExit={true}>
                <Portal>
                    <Dialog.Backdrop />
                    <Dialog.Positioner>
                        <Dialog.Content>
                            <Dialog.Header>
                                <Dialog.Title>Replace this draft?</Dialog.Title>
                                <Dialog.Description>
                                    Importing this song will discard your
                                    unsaved changes.
                                </Dialog.Description>
                            </Dialog.Header>
                            <Dialog.Footer>
                                <Dialog.CloseTrigger
                                    asChild={true}
                                    position="static">
                                    <Button size="sm">Cancel</Button>
                                </Dialog.CloseTrigger>
                                <Button
                                    onClick={handleConfirmImport}
                                    size="sm"
                                    variant="solid">
                                    Replace draft
                                </Button>
                            </Dialog.Footer>
                        </Dialog.Content>
                    </Dialog.Positioner>
                </Portal>
            </ConfirmationDialog>
        </Dialog.Root>
    );
}

export { SongImportDialog };
