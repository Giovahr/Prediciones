
export interface RegressionResult {
  intercept: number;
  coefficients: { [feature: string]: number };
  r2: number;
  r2Adjusted: number;
  rmse: number;
  mae: number;
  predictions: number[];
}

export interface Scenario {
  name: string;
  values: { [feature: string]: number };
  prediction: number;
}
