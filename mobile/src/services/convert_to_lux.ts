export function convertToLux(adc: number): number {
    // Prevent division by zero
    if (adc <= 0) {
        return 0;
    }

    // Calculate LDR resistance in ohms
    const resistance = 10000 * (1023 - adc) / adc;

    // Prevent division by zero at ADC = 1023
    if (resistance <= 0) {
        return Infinity;
    }

    // Example calibration constants
    const A = 500000;
    const gamma = 1.4;

    // Convert resistance to estimated lux
    const lux = Math.pow(A / resistance, 1 / gamma);

    return lux;
}