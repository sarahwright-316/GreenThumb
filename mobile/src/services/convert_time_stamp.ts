export function to_unix(utcDate: string): number {
    return Math.floor(new Date(utcDate).getTime() / 1000);
}

export function to_UTC(timestamp: number): string {
    return new Date(timestamp * 1000).toISOString();
}