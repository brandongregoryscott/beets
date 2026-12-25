import { SampleOverrideCopy } from "./sample-override-copy";

type SampleOverrideProps = { droneKey: string; droneMode: string; id: string };

/** Display an override for manual prep; never write the library or recipe. */
function SampleOverride(props: SampleOverrideProps) {
    const { droneKey, droneMode, id } = props;

    const snippet = `${JSON.stringify(id)}: { "key": ${JSON.stringify(droneKey)}, "mode": ${JSON.stringify(droneMode)} }`;

    return <SampleOverrideCopy key={snippet} snippet={snippet} />;
}

export { SampleOverride };
