export function light_category(light_measure: number) {
    let category: string = "";

    if (light_measure < 0) {
        throw new Error("Light measurement cannot be negative");
    }

    if (light_measure >= 10000) {
        category = "Full Sun";
    }

    else if (light_measure >= 2500) {
        category = "Partial Sun";
    }

    else if (light_measure >= 500) {
        category = "Partial Shade";
    }

    else {
        category = "Full Shade";
    }

    return category;
}


export function categoryToNumber(category: string): number {
    switch (category) {
        case 'Full Shade':
            return 0;
        case 'Partial Shade':
            return 1;
        case 'Partial Sun':
            return 2;
        case 'Full Sun':
            return 3;
        default:
            return 0;
    }
}