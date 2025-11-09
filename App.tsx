import React, { useState, useCallback } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import * as XLSX from "xlsx";
import { RegressionResult, Scenario } from './types';
import { parseDelimited, parseExcel, toNumeric } from './services/dataParser';
import { runRegression } from './services/regression';
import Card from './components/Card';

const FileUploadIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
    </svg>
);

const App: React.FC = () => {
    const [fileName, setFileName] = useState<string | null>(null);
    const [columns, setColumns] = useState<string[]>([]);
    const [data, setData] = useState<any[]>([]);
    const [target, setTarget] = useState("");
    const [features, setFeatures] = useState<string[]>([]);
    const [model, setModel] = useState<RegressionResult | null>(null);
    const [scenarios, setScenarios] = useState<Scenario[]>([]);
    const [error, setError] = useState<string | null>("");
    const [isLoading, setIsLoading] = useState(false);

    const handleFile = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
        setError(null);
        setModel(null);
        setColumns([]);
        setData([]);
        setTarget("");
        setFeatures([]);
        setScenarios([]);
        setFileName(null);
        const f = e.target.files?.[0];
        if (!f) return;

        setIsLoading(true);
        setFileName(f.name);

        try {
            let rows: any[];
            const ext = f.name.split(".").pop()?.toLowerCase() ?? '';
            if (["xlsx", "xls"].includes(ext)) {
                rows = await parseExcel(f);
            } else {
                rows = parseDelimited(await f.text());
            }
            const { data: numericData, numericColumns } = toNumeric(rows);
            if (!numericColumns.length) {
                throw new Error("No numeric columns found in the file.");
            }
            setColumns(numericColumns);
            setData(numericData);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setIsLoading(false);
            e.target.value = ''; // Reset file input
        }
    }, []);

    const train = useCallback(() => {
        if (!target || !features.length) {
            setError("Please select a target variable and at least one feature.");
            return;
        }
        setIsLoading(true);
        setError(null);
        setTimeout(() => { // Simulate processing time for better UX
            try {
                const res = runRegression(data, target, features);
                setModel(res);
                setScenarios([]);
            } catch (err: any) {
                setError(err.message);
                setModel(null);
            } finally {
                setIsLoading(false);
            }
        }, 500);
    }, [data, target, features]);

    const predict = useCallback((m: RegressionResult, v: any) => {
        return m.intercept + Object.entries(m.coefficients).reduce((sum, [feature, coeff]) => sum + (coeff || 0) * (v[feature] || 0), 0);
    }, []);

    const addScenario = useCallback(() => {
        if (!model) return;
        const baseValues: { [key: string]: number } = {};
        features.forEach((f) => {
            const validVals = data.map((r) => r[f]).filter((v) => typeof v === 'number' && !isNaN(v));
            const mean = validVals.length > 0 ? validVals.reduce((a, b) => a + b, 0) / validVals.length : 0;
            baseValues[f] = parseFloat(mean.toFixed(2));
        });
        const prediction = predict(model, baseValues);
        setScenarios(prev => [...prev, { name: `Scenario ${prev.length + 1}`, values: baseValues, prediction: prediction }]);
    }, [model, features, data, predict]);
    
    const updateScenario = useCallback((i: number, f: string, val: string) => {
        if (!model) return;
        const newScenarios = [...scenarios];
        const scenario = newScenarios[i];
        const numericValue = parseFloat(val);
        scenario.values[f] = isNaN(numericValue) ? 0 : numericValue;
        scenario.prediction = predict(model, scenario.values);
        setScenarios(newScenarios);
    }, [model, scenarios, predict]);

    const chartDataPred = model ? data.map((d, i) => ({
        index: i + 1,
        Actual: d[target],
        Predicted: model.predictions[i],
    })).filter(item => item.Actual !== undefined && item.Predicted !== undefined) : [];
    
    const chartDataScenarios = scenarios.map(s => ({ name: s.name, [target]: s.prediction }));

    return (
        <div className="min-h-screen bg-slate-100 font-sans text-slate-800 p-4 sm:p-6 md:p-8">
            <header className="text-center mb-8">
                <h1 className="text-4xl font-bold text-slate-900">Sales Prediction & Scenario Simulator</h1>
                <p className="text-slate-600 mt-2 max-w-2xl mx-auto">Upload your data, train a regression model, and explore potential outcomes with our interactive simulator.</p>
            </header>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Controls Column */}
                <aside className="lg:col-span-1 space-y-8">
                    <Card>
                        <h2 className="text-xl font-semibold mb-4 border-b pb-2">1. Upload Data</h2>
                        <label htmlFor="file-upload" className="cursor-pointer group">
                            <div className="border-2 border-dashed border-slate-300 rounded-lg p-8 text-center hover:border-blue-500 transition-colors">
                                <FileUploadIcon />
                                <p className="mt-2 text-sm text-slate-600">
                                    <span className="font-semibold text-blue-600">Click to upload</span> or drag and drop
                                </p>
                                <p className="text-xs text-slate-500">CSV, TXT, XLSX, or XLS</p>
                            </div>
                        </label>
                        <input id="file-upload" type="file" className="hidden" accept=".csv,.txt,.tsv,.xlsx,.xls" onChange={handleFile} />
                        {fileName && <p className="text-sm text-slate-700 mt-4">Loaded: <span className="font-semibold">{fileName}</span></p>}
                    </Card>

                    {columns.length > 0 && (
                        <Card>
                            <h2 className="text-xl font-semibold mb-4 border-b pb-2">2. Configure Model</h2>
                            <div className="space-y-4">
                                <div>
                                    <label htmlFor="target-select" className="block text-sm font-medium text-slate-700 mb-1">Target Variable (Y)</label>
                                    <select id="target-select" value={target} onChange={(e) => setTarget(e.target.value)} className="w-full p-2 border border-slate-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500">
                                        <option value="">Select...</option>
                                        {columns.map(c => <option key={c} value={c}>{c}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Features (X)</label>
                                    <div className="flex flex-wrap gap-2">
                                        {columns.filter(c => c !== target).map(c => (
                                            <button key={c} onClick={() => setFeatures(f => f.includes(c) ? f.filter(x => x !== c) : [...f, c])}
                                                className={`px-3 py-1 text-xs rounded-full border transition-colors ${features.includes(c) ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'}`}>
                                                {c}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                            <button onClick={train} disabled={isLoading || !target || features.length === 0} className="w-full mt-6 bg-blue-600 text-white font-bold py-2 px-4 rounded-md hover:bg-blue-700 transition-colors disabled:bg-slate-400 disabled:cursor-not-allowed">
                                {isLoading ? 'Training...' : 'Train Model'}
                            </button>
                        </Card>
                    )}
                </aside>

                {/* Results Column */}
                <main className="lg:col-span-2 space-y-8">
                     {error && <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-lg" role="alert">{error}</div>}

                    {!model && !isLoading && (
                        <Card className="flex flex-col items-center justify-center h-full text-center">
                            <h2 className="text-2xl font-semibold text-slate-700">Awaiting Model Training</h2>
                            <p className="text-slate-500 mt-2">Upload data and configure your model to see the results here.</p>
                        </Card>
                    )}
                    {isLoading && !model && (
                         <Card className="flex flex-col items-center justify-center h-full text-center">
                            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
                            <p className="text-slate-500 mt-4">{fileName ? 'Processing file...' : 'Loading...'}</p>
                        </Card>
                    )}

                    {model && (
                        <>
                            <Card>
                                <h2 className="text-xl font-semibold mb-4 border-b pb-2">3. Model Results</h2>
                                {/* Fix: Replaced Object.entries with Object.keys to correctly infer coefficient value types as 'number' and resolve TypeScript errors. */}
                                <div className="text-sm font-mono bg-slate-50 p-3 rounded-md mb-4 break-words">
                                    <span className="font-bold">{target}</span> = {model.intercept.toFixed(3)} {Object.keys(model.coefficients).map(k => { const v = model.coefficients[k]; return `${v >= 0 ? '+' : '-'} ${Math.abs(v).toFixed(3)} * ${k}` }).join(' ')}
                                </div>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
                                    <div><p className="text-sm text-slate-500">R²</p><p className="font-semibold text-lg">{model.r2.toFixed(3)}</p></div>
                                    <div><p className="text-sm text-slate-500">R² Adjusted</p><p className="font-semibold text-lg">{model.r2Adjusted.toFixed(3)}</p></div>
                                    <div><p className="text-sm text-slate-500">RMSE</p><p className="font-semibold text-lg">{model.rmse.toFixed(3)}</p></div>
                                    <div><p className="text-sm text-slate-500">MAE</p><p className="font-semibold text-lg">{model.mae.toFixed(3)}</p></div>
                                </div>
                                <div className="mt-6">
                                    <h3 className="font-semibold mb-2">Actual vs. Predicted</h3>
                                    <ResponsiveContainer width="100%" height={300}>
                                        <LineChart data={chartDataPred} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                                            <CartesianGrid strokeDasharray="3 3" />
                                            <XAxis dataKey="index" label={{ value: 'Observation', position: 'insideBottom', offset: -5 }}/>
                                            <YAxis />
                                            <Tooltip />
                                            <Legend />
                                            <Line type="monotone" dataKey="Actual" stroke="#10b981" dot={false} />
                                            <Line type="monotone" dataKey="Predicted" stroke="#3b82f6" dot={false} />
                                        </LineChart>
                                    </ResponsiveContainer>
                                </div>
                            </Card>

                            <Card>
                                <div className="flex justify-between items-center mb-4 border-b pb-2">
                                    <h2 className="text-xl font-semibold">4. Scenario Simulator</h2>
                                    <button onClick={addScenario} className="bg-green-600 text-white font-bold py-2 px-4 rounded-md hover:bg-green-700 transition-colors text-sm">+ Add Scenario</button>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {scenarios.map((s, i) => (
                                    <div key={i} className="border border-slate-200 rounded-lg p-4 bg-slate-50">
                                        <h4 className="font-semibold mb-2">{s.name}</h4>
                                        <div className="space-y-2">
                                            {features.map((f) => (
                                                <div key={f} className="grid grid-cols-3 items-center gap-2">
                                                    <label className="text-xs text-slate-600 truncate col-span-1" title={f}>{f}</label>
                                                    <input type="number" value={s.values[f]} onChange={(e) => updateScenario(i, f, e.target.value)}
                                                        className="w-full p-1 border border-slate-300 rounded-md shadow-sm text-sm col-span-2"/>
                                                </div>
                                            ))}
                                        </div>
                                        <p className="mt-3 pt-3 border-t text-center">Predicted {target}: <b className="text-blue-600 text-lg">{s.prediction.toFixed(2)}</b></p>
                                    </div>
                                ))}
                                </div>
                                {scenarios.length > 0 && (
                                    <div className="mt-6">
                                        <h3 className="font-semibold mb-2">Scenario Predictions</h3>
                                        <ResponsiveContainer width="100%" height={300}>
                                            <LineChart data={chartDataScenarios} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                                                <CartesianGrid strokeDasharray="3 3" />
                                                <XAxis dataKey="name" />
                                                <YAxis />
                                                <Tooltip />
                                                <Legend />
                                                <Line type="monotone" dataKey={target} stroke="#3b82f6" strokeWidth={2} />
                                            </LineChart>
                                        </ResponsiveContainer>
                                    </div>
                                )}
                            </Card>
                        </>
                    )}
                </main>
            </div>
        </div>
    );
};

export default App;
