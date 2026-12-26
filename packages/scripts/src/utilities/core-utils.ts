class CoreUtils {
    static hashString(value: string) {
        let hash = 5381;

        for (let charIndex = 0; charIndex < value.length; charIndex += 1) {
            hash = (hash * 33) ^ value.charCodeAt(charIndex);
        }

        return hash >>> 0;
    }

    /** Returns a quasi-random number between 0-1 based on given seed number */
    static random(seed: number) {
        const scaled = Math.sin(seed) * 10000;

        return scaled - Math.floor(scaled);
    }

    /** Returns a quasi-random number between min-max based on given seed number */
    static randomFromInterval(min: number, max: number, seed?: number) {
        const randomNumber = seed != null ? this.random(seed) : Math.random();

        return Math.floor(randomNumber * (max - min + 1) + min);
    }
}

export { CoreUtils };
