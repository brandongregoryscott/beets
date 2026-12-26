import { isDate } from "lodash-es";

class DateUtils {
    static formatDebugTimestamp(dateOrTimestampInMs: Date | number): string {
        const date = isDate(dateOrTimestampInMs)
            ? dateOrTimestampInMs
            : new Date(dateOrTimestampInMs);
        const hours = date.getHours();
        const minutes = date.getMinutes();
        const seconds = date.getSeconds();
        const period = hours >= 12 ? "PM" : "AM";
        const displayHours = hours % 12 === 0 ? 12 : hours % 12;

        return `${padTime(displayHours)}:${padTime(minutes)}:${padTime(seconds)} ${period}`;
    }

    static formatTime(seconds: number): string {
        const safeSeconds = Math.max(0, Math.floor(seconds));
        const minutes = Math.floor(safeSeconds / 60);
        const remainderSeconds = safeSeconds % 60;

        return `${padTime(minutes)}:${padTime(remainderSeconds)}`;
    }
}

function padTime(value: number): string {
    return value.toString().padStart(2, "0");
}

export { DateUtils };
