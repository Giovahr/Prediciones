
import { RegressionResult } from "../types";

export function runRegression(data: any[], yCol: string, xCols: string[]): RegressionResult {
  const X: number[][] = [];
  const y: number[] = [];
  const validData = data.filter(r => {
      const yv = r[yCol];
      if (yv == null || isNaN(yv)) return false;
      return xCols.every(x => r[x] != null && !isNaN(r[x]));
  });

  validData.forEach((r) => {
    X.push([1, ...xCols.map(x => r[x])]);
    y.push(r[yCol]);
  });
  
  if (X.length < xCols.length + 1) {
    throw new Error("Not enough data points to perform regression. You need more rows than features.");
  }

  const transpose = (m: number[][]) => m[0].map((_, i) => m.map((r) => r[i]));
  const multiply = (a: number[][], b: number[][]): number[][] => {
    const res = Array(a.length).fill(0).map(() => Array(b[0].length).fill(0));
    for (let i = 0; i < a.length; i++)
      for (let k = 0; k < b.length; k++)
        for (let j = 0; j < b[0].length; j++)
          res[i][j] += a[i][k] * b[k][j];
    return res;
  };

  const invert = (M: number[][]): number[][] => {
    const n = M.length;
    const A = M.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
    for (let i = 0; i < n; i++) {
      let pivot = i;
      while(pivot < n && Math.abs(A[pivot][i]) < 1e-12) pivot++;
      if (pivot === n) throw new Error("Matrix is singular and cannot be inverted.");
      [A[i], A[pivot]] = [A[pivot], A[i]];

      const pVal = A[i][i];
      for (let j = i; j < 2 * n; j++) A[i][j] /= pVal;
      
      for (let r = 0; r < n; r++) {
        if (r === i) continue;
        const factor = A[r][i];
        for (let j = i; j < 2 * n; j++) A[r][j] -= factor * A[i][j];
      }
    }
    return A.map((r) => r.slice(n));
  };

  const Xt = transpose(X);
  const XtX = multiply(Xt, X);
  const XtY = multiply(Xt, y.map((v) => [v]));
  const B = multiply(invert(XtX), XtY).map((r) => r[0]);

  const intercept = B[0];
  const coeffs: { [key: string]: number } = {};
  xCols.forEach((x, i) => (coeffs[x] = B[i + 1]));

  const predictions = X.map((r) => r.reduce((s, v, j) => s + v * B[j], 0));
  const meanY = y.reduce((a, b) => a + b, 0) / y.length;
  const ssRes = y.reduce((s, v, i) => s + (v - predictions[i]) ** 2, 0);
  const ssTot = y.reduce((s, v) => s + (v - meanY) ** 2, 0);

  if (ssTot === 0) {
    return { intercept, coefficients: coeffs, r2: 1, r2Adjusted: 1, rmse: 0, mae: 0, predictions };
  }
  
  const r2 = 1 - ssRes / ssTot;
  const n = y.length;
  const p = xCols.length;
  const r2Adj = n - p - 1 > 0 ? 1 - (1 - r2) * ((n - 1) / (n - p - 1)) : r2;
  const rmse = Math.sqrt(ssRes / n);
  const mae = predictions.reduce((s, v, i) => s + Math.abs(v - y[i]), 0) / n;

  return { intercept, coefficients: coeffs, r2, r2Adjusted: r2Adj, rmse, mae, predictions };
}
