//this function returns the time category that the light data belongs in 
//categories are :
//8, 10, 12, 14, 16, 18, 20
export function get_time_category(timestamp: string) {
    const date = new Date(timestamp);
    const hour = date.getHours();

    const category = Math.floor((hour - 7) / 2) * 2 + 8;

    return category;

}