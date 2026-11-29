// export function convertToLux(adc: number): number {
//     // Prevent division by zero
//     if (adc <= 0) {
//         return 0;
//     }

//     // Calculate LDR resistance in ohms
//     const resistance = 10000 * (1023 - adc) / adc;

//     // Prevent division by zero at ADC = 1023
//     if (resistance <= 0) {
//         return Infinity;
//     }

//     // Example calibration constants
//     const A = 500000;
//     const gamma = 1.4;

//     // Convert resistance to estimated lux
//     const lux = Math.pow(A / resistance, 1 / gamma);

//     return lux;
// }


export function convertToLux(adc: number): number {
    // Keep the ADC reading between 0 and 1023
    const reading = Math.max(0, Math.min(adc, 1023));

    // Normalize the reading to a number between 0 and 1
    const normalized = reading / 1023;

    // Simulate lux using a nonlinear scale
    const lux = Math.pow(normalized, 3) * 15000;

    return lux;
}