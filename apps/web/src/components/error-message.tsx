import { Alert } from "@chakra-ui/react";

type ErrorMessageProps = { message: string };

const ErrorMessage = (props: ErrorMessageProps) => {
    const { message } = props;

    return (
        <Alert.Root role="alert" status="error">
            <Alert.Indicator />
            <Alert.Content>
                <Alert.Title>{message}</Alert.Title>
            </Alert.Content>
        </Alert.Root>
    );
};

export { ErrorMessage };
