type PlayIconProps = {
    size?: number;
};

function PlayIcon(props: PlayIconProps) {
    const { size = 16 } = props;

    return (
        <svg
            fill="none"
            height={size}
            viewBox="0 0 50 50"
            width={size}
            xmlns="http://www.w3.org/2000/svg">
            <path
                d="M13.224 3.38654C11.7594 2.4801 9.91875 2.45021 8.42448 3.29689C6.93021 4.14357 6 5.73732 6 7.47053V42.533C6 44.2662 6.93021 45.86 8.42448 46.7067C9.91875 47.5533 11.7594 47.5135 13.224 46.617L41.724 29.0858C43.1391 28.2192 44 26.6752 44 25.0018C44 23.3283 43.1391 21.7944 41.724 20.9178L13.224 3.38654Z"
                fill="#0D0D0D"
            />
        </svg>
    );
}

export { PlayIcon };
