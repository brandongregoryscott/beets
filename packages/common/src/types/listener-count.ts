/** Station streams include station; a global count snapshot omits it. */
type ListenerCount = {
    count: number;
    station?: string;
};

export type { ListenerCount };
