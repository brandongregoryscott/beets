import { isEmpty } from "lodash-es";
import PocketBaseClient from "pocketbase";

class Pocketbase {
    static async connect(
        url = process.env.POCKETBASE_URL ?? "http://127.0.0.1:8090"
    ): Promise<PocketBaseClient> {
        const email = process.env.POCKETBASE_SUPERUSER_EMAIL;
        const password = process.env.POCKETBASE_SUPERUSER_PASSWORD;

        if (
            email == null ||
            isEmpty(email) ||
            password == null ||
            isEmpty(password)
        ) {
            throw new Error(
                "Set POCKETBASE_SUPERUSER_EMAIL and POCKETBASE_SUPERUSER_PASSWORD"
            );
        }

        const client = new PocketBaseClient(url);

        await client
            .collection("_superusers")
            .authWithPassword(email, password);

        return client;
    }
}

export { Pocketbase };
