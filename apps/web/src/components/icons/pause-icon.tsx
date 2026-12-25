type PauseIconProps = {
    size?: number;
};

function PauseIcon(props: PauseIconProps) {
    const { size = 16 } = props;

    return (
        <svg
            fill="none"
            height={size}
            viewBox="0 0 50 50"
            width={size}
            xmlns="http://www.w3.org/2000/svg">
            <path
                d="M13.8 5.875C11.15 5.875 9 8.0166 9 10.6562V39.3438C9 41.9834 11.15 44.125 13.8 44.125H17C19.65 44.125 21.8 41.9834 21.8 39.3438V10.6562C21.8 8.0166 19.65 5.875 17 5.875H13.8ZM33 5.875C30.35 5.875 28.2 8.0166 28.2 10.6562V39.3438C28.2 41.9834 30.35 44.125 33 44.125H36.2C38.85 44.125 41 41.9834 41 39.3438V10.6562C41 8.0166 38.85 5.875 36.2 5.875H33Z"
                fill="#0D0D0D"
            />
        </svg>
    );
}

export { PauseIcon };
