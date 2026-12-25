import {
    Alert,
    Badge,
    Box,
    Button,
    Card,
    Checkbox,
    Dialog,
    Field,
    Heading,
    HStack,
    Input,
    Portal,
    Progress,
    SimpleGrid,
    Stack,
    Text,
    Textarea,
} from "@chakra-ui/react";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
    AdminLayout,
    ErrorMessage,
    Tooltip,
    LoadingBar,
    RichSelect,
    SearchableSelect,
    toaster,
} from "@/components";

const BUTTON_VARIANTS = [
    "solid",
    "outline",
    "subtle",
    "surface",
    "ghost",
    "plain",
] as const;

const ALERT_STATUSES = [
    "info",
    "warning",
    "error",
    "success",
    "neutral",
] as const;

const Route = createFileRoute("/admin/component-gallery")({
    component: ComponentGalleryPage,
});

function ComponentGalleryPage() {
    const [visibility, setVisibility] = useState("unlisted");
    const [sample, setSample] = useState("");
    const [count, setCount] = useState(0);
    const [progress, setProgress] = useState(40);

    const handlePress = () => setCount((value) => value + 1);

    const handleAdvance = () =>
        setProgress((value) => Math.min(100, value + 20));

    const handleReset = () => {
        setCount(0);
        setProgress(40);
    };

    return (
        <AdminLayout
            description="A working shelf of our typography, controls, and feedback. Try the controls and tab through them to preview focus states."
            title="Component gallery">
            <Stack aria-labelledby="typography-title" as="section" gap="5">
                <Heading as="h2" id="typography-title" size="xl">
                    01 / Typography &amp; tokens
                </Heading>
                <SimpleGrid columns={{ base: 1, md: 2 }} gap="6">
                    <Stack border="2px solid" borderColor="ink" gap="4" p="6">
                        <Heading as="h3" size="2xl">
                            Music worth sharing.
                        </Heading>
                        <Text>
                            Roboto Mono gives every word a little room. Body
                            text stays readable, even when the notes run long.
                        </Text>
                        <Text color="muted" fontSize="sm">
                            Secondary text / labels / metadata
                        </Text>
                        <Text>
                            <a href="#buttons-title">Jump to the buttons →</a>
                        </Text>
                    </Stack>
                    <SimpleGrid columns={2} gap="4">
                        {[
                            "paper",
                            "ink",
                            "info",
                            "warning",
                            "danger",
                            "muted",
                        ].map((color) => (
                            <Stack gap="2" key={color}>
                                <Box
                                    bg={color}
                                    border="2px solid"
                                    borderColor="ink"
                                    h="12"
                                />
                                <Text fontSize="xs">{color}</Text>
                            </Stack>
                        ))}
                    </SimpleGrid>
                </SimpleGrid>
            </Stack>

            <Stack aria-labelledby="buttons-title" as="section" gap="5">
                <Heading as="h2" id="buttons-title" size="xl">
                    02 / Buttons
                </Heading>
                <HStack flexWrap="wrap" gap="5">
                    {BUTTON_VARIANTS.map((variant) => (
                        <Button
                            key={variant}
                            onClick={handlePress}
                            variant={variant}>
                            {variant}
                        </Button>
                    ))}
                </HStack>
                <HStack flexWrap="wrap" gap="5">
                    <Button onClick={handlePress} size="xs">
                        Extra small
                    </Button>
                    <Button onClick={handlePress} size="sm">
                        Small
                    </Button>
                    <Button onClick={handlePress} size="lg">
                        Large
                    </Button>
                    <Button disabled={true}>Disabled</Button>
                    <Button loading={true} loadingText="Saving">
                        Save
                    </Button>
                </HStack>
                <Text fontSize="sm" role="status">
                    Button presses: {count}
                </Text>
            </Stack>

            <Stack aria-labelledby="forms-title" as="section" gap="5">
                <Heading as="h2" id="forms-title" size="xl">
                    03 / Form controls
                </Heading>
                <SimpleGrid columns={{ base: 1, md: 2 }} gap="8">
                    <Stack gap="6">
                        <Field.Root required={true}>
                            <Field.Label>
                                Playlist name <Field.RequiredIndicator />
                            </Field.Label>
                            <Input placeholder="Late night loops" />
                            <Field.HelperText>
                                Give your playlist a memorable name.
                            </Field.HelperText>
                        </Field.Root>
                        <Field.Root>
                            <Field.Label>Description</Field.Label>
                            <Textarea
                                placeholder="A few words about this playlist…"
                                rows={4}
                            />
                        </Field.Root>
                        <Field.Root>
                            <Field.Label>Visibility</Field.Label>
                            <RichSelect
                                ariaLabel="Visibility"
                                items={[
                                    { label: "Public", value: "public" },
                                    { label: "Unlisted", value: "unlisted" },
                                    { label: "Private", value: "private" },
                                ]}
                                onSelect={setVisibility}
                                value={visibility}
                            />
                            <Field.HelperText>
                                Rich select · choose from fixed options.
                            </Field.HelperText>
                        </Field.Root>
                    </Stack>
                    <Stack gap="6">
                        <Field.Root>
                            <Field.Label>Sample search</Field.Label>
                            <SearchableSelect
                                ariaLabel="Sample search"
                                items={[
                                    {
                                        label: "boombap/drums/kick",
                                        value: "kick",
                                    },
                                    {
                                        label: "boombap/drums/snare",
                                        value: "snare",
                                    },
                                    {
                                        label: "boombap/hats/closed",
                                        value: "hat",
                                    },
                                    {
                                        label: "boombap/bass/warm",
                                        value: "bass",
                                    },
                                ]}
                                onSelect={setSample}
                                placeholder="Search samples…"
                                value={sample}
                            />
                            <Field.HelperText>
                                Combobox · type a sample name or path to filter.
                            </Field.HelperText>
                        </Field.Root>
                        <Field.Root invalid={true}>
                            <Field.Label>Invalid input</Field.Label>
                            <Input defaultValue="Too short" />
                            <Field.ErrorText>
                                Use at least 10 characters.
                            </Field.ErrorText>
                        </Field.Root>
                        <Field.Root disabled={true}>
                            <Field.Label>Disabled input</Field.Label>
                            <Input defaultValue="Read-only preview" />
                        </Field.Root>
                        <Checkbox.Root
                            colorPalette="gray"
                            defaultChecked={true}>
                            <Checkbox.HiddenInput />
                            <Checkbox.Control />
                            <Checkbox.Label>
                                Repeat this playlist
                            </Checkbox.Label>
                        </Checkbox.Root>
                        <Checkbox.Root colorPalette="gray" disabled={true}>
                            <Checkbox.HiddenInput />
                            <Checkbox.Control />
                            <Checkbox.Label>Disabled option</Checkbox.Label>
                        </Checkbox.Root>
                    </Stack>
                </SimpleGrid>
            </Stack>

            <Stack aria-labelledby="cards-title" as="section" gap="5">
                <Heading as="h2" id="cards-title" size="xl">
                    04 / Cards &amp; badges
                </Heading>
                <SimpleGrid columns={{ base: 1, md: 3 }} gap="6">
                    {(["outline", "elevated", "subtle"] as const).map(
                        (variant) => (
                            <Card.Root key={variant} variant={variant}>
                                <Card.Header>
                                    <Badge
                                        alignSelf="start"
                                        colorPalette="gray">
                                        {variant}
                                    </Badge>
                                    <Card.Title as="h3">
                                        A small playlist
                                    </Card.Title>
                                </Card.Header>
                                <Card.Body>
                                    <Card.Description>
                                        A selection of songs for the station.
                                        Arrange the order and settle into a
                                        groove.
                                    </Card.Description>
                                </Card.Body>
                                <Card.Footer>
                                    <Button onClick={handlePress} size="sm">
                                        Play this ▶
                                    </Button>
                                </Card.Footer>
                            </Card.Root>
                        )
                    )}
                </SimpleGrid>
            </Stack>

            <Stack aria-labelledby="feedback-title" as="section" gap="5">
                <Heading as="h2" id="feedback-title" size="xl">
                    05 / Feedback
                </Heading>
                <SimpleGrid columns={{ base: 1, md: 2 }} gap="6">
                    {ALERT_STATUSES.map((status) => (
                        <Alert.Root key={status} status={status}>
                            <Alert.Indicator />
                            <Alert.Content>
                                <Alert.Title>{status}</Alert.Title>
                                <Alert.Description>
                                    A preview of the {status} message style.
                                </Alert.Description>
                            </Alert.Content>
                        </Alert.Root>
                    ))}
                    <ErrorMessage message="An example of the app’s error message." />
                </SimpleGrid>
                <Stack gap="3">
                    <Heading as="h3" size="md">
                        Toasts
                    </Heading>
                    <HStack flexWrap="wrap" gap="3">
                        {ALERT_STATUSES.map((status) => {
                            function handlePreviewToast() {
                                toaster.update("gallery-toast-preview", {
                                    priority: 8,
                                    title: `A preview of the ${status} toast.`,
                                    type: status,
                                });
                            }

                            return (
                                <Button
                                    key={status}
                                    onClick={handlePreviewToast}
                                    size="sm">
                                    Show {status} toast
                                </Button>
                            );
                        })}
                    </HStack>
                </Stack>
                <Stack gap="6" maxW="xl">
                    <Progress.Root value={progress}>
                        <Progress.Label>
                            Saving playlist / {progress}%
                        </Progress.Label>
                        <Progress.Track>
                            <Progress.Range />
                        </Progress.Track>
                    </Progress.Root>
                    <Progress.Root value={null}>
                        <Progress.Label>Loading playlist</Progress.Label>
                        <Progress.Track>
                            <Progress.Range />
                        </Progress.Track>
                    </Progress.Root>
                    <HStack flexWrap="wrap" gap="5">
                        <Button
                            disabled={progress === 100}
                            onClick={handleAdvance}
                            size="sm">
                            Advance progress
                        </Button>
                        <Button onClick={handleReset} size="sm">
                            Reset demo
                        </Button>
                    </HStack>
                    <Tooltip text="Tooltips also open when focused with the keyboard.">
                        <Text
                            as="span"
                            textDecoration="underline"
                            textDecorationStyle="dotted">
                            Hover or focus for a tooltip
                        </Text>
                    </Tooltip>
                    <LoadingBar />
                </Stack>
            </Stack>
            <Stack aria-labelledby="dialogs-title" as="section" gap="5">
                <Heading as="h2" id="dialogs-title" size="xl">
                    06 / Dialogs
                </Heading>
                <Dialog.Root lazyMount={true} unmountOnExit={true}>
                    <Dialog.Trigger asChild={true}>
                        <Button alignSelf="start" size="sm">
                            Open example dialog
                        </Button>
                    </Dialog.Trigger>
                    <Portal>
                        <Dialog.Backdrop />
                        <Dialog.Positioner>
                            <Dialog.Content>
                                <Dialog.Header>
                                    <Dialog.Title>Example dialog</Dialog.Title>
                                    <Dialog.Description>
                                        Preview the title, description, and
                                        actions used in a modal dialog.
                                    </Dialog.Description>
                                </Dialog.Header>
                                <Dialog.Body>
                                    <Text>
                                        Try pressing Escape or selecting Done to
                                        return to the gallery.
                                    </Text>
                                </Dialog.Body>
                                <Dialog.Footer>
                                    <Dialog.CloseTrigger
                                        asChild={true}
                                        position="static">
                                        <Button size="sm" variant="solid">
                                            Done
                                        </Button>
                                    </Dialog.CloseTrigger>
                                </Dialog.Footer>
                            </Dialog.Content>
                        </Dialog.Positioner>
                    </Portal>
                </Dialog.Root>
            </Stack>
        </AdminLayout>
    );
}

// eslint-disable-next-line collation/export-matches-filename
export { Route };
