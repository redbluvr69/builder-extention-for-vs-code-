import React, { useState, useEffect, useRef } from 'react';
import {
    Search, Lightbulb, AlertTriangle, ArrowRight, CheckCircle,
    Terminal, Code, Play, RefreshCw, ChevronRight, Edit3, Loader2,
    Globe
} from 'lucide-react';

const apiKey = ""; // The execution environment provides the key at runtime.

// --- API Helpers ---

const fetchWithRetry = async (url, options, retries = 5) => {
    const delays = [1000, 2000, 4000, 8000, 16000];
    for (let i = 0; i < retries; i++) {
        try {
            const res = await fetch(url, options);
            if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
            return await res.json();
        } catch (e) {
            if (i === retries - 1) throw e;
            await new Promise(r => setTimeout(r, delays[i]));
        }
    }
};

const callGemini = async (prompt, systemInstruction, schema = null, useSearch = false) => {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=${apiKey}`;

    // Casting as 'any' prevents the TS2339 property errors
    const payload: any = {
        contents: [{ parts: [{ text: prompt }] }],
        systemInstruction: { parts: [{ text: systemInstruction }] }
    };

    if (schema) {
        payload.generationConfig = {
            responseMimeType: "application/json",
            responseSchema: schema
        };
    }

    if (useSearch) {
        payload.tools = [{ google_search: {} }];
    }

    const result = await fetchWithRetry(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });

    const text = result.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error("No response from AI");

    return schema ? JSON.parse(text) : text;
};
// --- Schemas ---

const researchSchema = {
    type: "OBJECT",
    properties: {
        refinedIdea: { type: "STRING", description: "The final polished, professional version of the app idea." },
        opportunities: { type: "ARRAY", items: { type: "STRING" }, description: "Market gaps and unique selling points." },
        failurePoints: { type: "ARRAY", items: { type: "STRING" }, description: "Potential technical or market risks." },
        suggestedImprovements: { type: "ARRAY", items: { type: "STRING" }, description: "Features to add to make it stand out." }
    },
    required: ["refinedIdea", "opportunities", "failurePoints", "suggestedImprovements"]
};

const planSchema = {
    type: "OBJECT",
    properties: {
        steps: {
            type: "ARRAY",
            items: {
                type: "OBJECT",
                properties: {
                    title: { type: "STRING" },
                    description: { type: "STRING", description: "Detailed explanation of what to do." },
                    codeSnippets: { type: "STRING", description: "Code snippets or terminal commands. Use standard markdown ``` for code." }
                },
                required: ["title", "description", "codeSnippets"]
            }
        }
    },
    required: ["steps"]
};

// --- Components ---

const FormattedText = ({ text }) => {
    if (!text) return null;
    // Simple parser to separate code blocks from normal text
    const parts = text.split(/(```[\s\S]*?```)/g);

    return (
        <div className="space-y-4 text-slate-300">
            {parts.map((part, index) => {
                if (part.startsWith('```') && part.endsWith('```')) {
                    const content = part.substring(3, part.length - 3);
                    const firstLineBreak = content.indexOf('\n');
                    const language = firstLineBreak > -1 ? content.substring(0, firstLineBreak).trim() : '';
                    const code = firstLineBreak > -1 ? content.substring(firstLineBreak + 1) : content;

                    return (
                        <div key={index} className="relative rounded-lg overflow-hidden bg-slate-900 border border-slate-700 my-4">
                            {language && (
                                <div className="bg-slate-800 text-slate-400 text-xs px-4 py-1 border-b border-slate-700 font-mono">
                                    {language}
                                </div>
                            )}
                            <pre className="p-4 overflow-x-auto text-sm font-mono text-emerald-400">
                                <code>{code}</code>
                            </pre>
                        </div>
                    );
                }
                return <p key={index} className="whitespace-pre-wrap leading-relaxed">{part}</p>;
            })}
        </div>
    );
};

export default function App() {
    const [phase, setPhase] = useState('input'); // input, researching, review, planning, execution
    const [rawIdea, setRawIdea] = useState('');
    const [researchData, setResearchData] = useState(null);
    const [planData, setPlanData] = useState<any[]>([]); // Initialize as empty array
    const [feedback, setFeedback] = useState('');
    const [activeStepIndex, setActiveStepIndex] = useState(0);
    const [completedSteps, setCompletedSteps] = useState([]);
    const [loadingMsg, setLoadingMsg] = useState('');
    const [error, setError] = useState('');

    const endRef = useRef(null);

    const handleResearch = async (isRefinement = false) => {
        setPhase('researching');
        setError('');

        const messages = [
            "Connecting to deep web search...",
            "Analyzing market trends and competitors...",
            "Identifying architectural failure points...",
            "Synthesizing optimal product strategy..."
        ];

        let msgIndex = 0;
        const msgInterval = setInterval(() => {
            setLoadingMsg(messages[msgIndex % messages.length]);
            msgIndex++;
        }, 2500);

        try {
            const systemInstruction = "You are an elite AI Product Manager...";
            let prompt = `Analyze this app idea: "${rawIdea}". Provide a comprehensive JSON analysis.`;

            // CHANGE 1: Use researchSchema here, not planSchema
            const result = await callGemini(prompt, systemInstruction, researchSchema, true);

            if (result) {
                // CHANGE 2: Set researchData and move to 'review' phase
                setResearchData(result);
                setPhase('review');
                setFeedback('');
            }
        } catch (err) {
            setError("An error occurred during research. Please try again.");
            setPhase('input');
        } finally {
            clearInterval(msgInterval);
        }
    };

    const handlePlan = async () => {
        setPhase('planning');
        setError('');
        setLoadingMsg("Architecting the codebase and defining step-by-step implementation...");

        try {
            const systemInstruction = "You are a Lead Software Engineer. The product manager and user have finalized an app idea. Your job is to break down the development into a logical, sequential step-by-step guide. Include commands for initialization, exact file structures, and core code logic. Do NOT skip steps.";
            const prompt = `The approved app idea is: "${researchData.refinedIdea}". The suggested improvements are: ${researchData.suggestedImprovements.join(', ')}. Create a technical step-by-step execution plan in JSON.`;

            const result = await callGemini(prompt, systemInstruction, planSchema, false);
            setPlanData(result.steps);
            setPhase('execution');
        } catch (err) {
            setError("An error occurred while generating the plan. Please try again.");
            setPhase('review');
        }
    };

    const toggleStepCompletion = (index) => {
        if (completedSteps.includes(index)) {
            setCompletedSteps(completedSteps.filter(i => i !== index));
        } else {
            setCompletedSteps([...completedSteps, index]);
            if (index === activeStepIndex && index < planData.length - 1) {
                setActiveStepIndex(index + 1);
            }
        }
    };

    return (
        <div className="min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-indigo-500/30">

            {/* Header */}
            <header className="border-b border-slate-800 bg-slate-900/50 backdrop-blur-md sticky top-0 z-50">
                <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-indigo-500 flex items-center justify-center">
                            <Code size={18} className="text-white" />
                        </div>
                        <h1 className="text-xl font-bold bg-gradient-to-r from-indigo-400 to-cyan-400 bg-clip-text text-transparent">
                            Architect AI
                        </h1>
                    </div>
                    {phase === 'execution' && (
                        <div className="text-sm font-medium text-slate-400 bg-slate-800 px-4 py-1.5 rounded-full border border-slate-700">
                            Progress: {Math.round((completedSteps.length / planData.length) * 100)}%
                        </div>
                    )}
                </div>
            </header>

            <main className="max-w-6xl mx-auto px-6 py-8">
                {error && (
                    <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 flex items-center gap-3">
                        <AlertTriangle size={20} />
                        <p>{error}</p>
                    </div>
                )}

                {/* Phase 1: Input */}
                {phase === 'input' && (
                    <div className="max-w-2xl mx-auto mt-12 animate-in fade-in slide-in-from-bottom-4 duration-700">
                        <div className="text-center mb-10">
                            <h2 className="text-4xl font-extrabold tracking-tight mb-4">What do you want to build?</h2>
                            <p className="text-slate-400 text-lg">Describe your app idea. Our AI will search the web, analyze the market, find potential pitfalls, and guide you to a finalized product.</p>
                        </div>

                        <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden focus-within:border-indigo-500/50 transition-colors">
                            <textarea
                                value={rawIdea}
                                onChange={(e) => setRawIdea(e.target.value)}
                                placeholder="e.g., An app that tracks my house plants, reminds me to water them based on local weather, and uses the camera to detect diseases..."
                                className="w-full h-48 bg-transparent text-slate-100 p-6 resize-none outline-none text-lg placeholder:text-slate-600"
                            />
                            <div className="bg-slate-800/50 p-4 border-t border-slate-800 flex justify-end">
                                <button
                                    onClick={() => handleResearch(false)}
                                    disabled={!rawIdea.trim()}
                                    className="bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 disabled:cursor-not-allowed text-white px-6 py-2.5 rounded-lg font-medium flex items-center gap-2 transition-all shadow-lg shadow-indigo-500/20"
                                >
                                    <Search size={18} />
                                    Deep Research Idea
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Phase 2: Loading (Research/Planning) */}
                {(phase === 'researching' || phase === 'planning') && (
                    <div className="flex flex-col items-center justify-center py-32 animate-in fade-in duration-500">
                        <div className="relative">
                            <div className="absolute inset-0 bg-indigo-500 blur-xl opacity-20 rounded-full animate-pulse"></div>
                            <div className="w-16 h-16 bg-slate-800 border border-slate-700 rounded-2xl flex items-center justify-center relative z-10 shadow-2xl">
                                <Loader2 className="w-8 h-8 text-indigo-400 animate-spin" />
                            </div>
                        </div>
                        <h3 className="mt-8 text-xl font-medium text-slate-200">{loadingMsg}</h3>
                        {phase === 'researching' && (
                            <div className="mt-4 flex items-center gap-2 text-sm text-slate-500">
                                <Globe size={14} />
                                <span>Web Search Grounding Active</span>
                            </div>
                        )}
                    </div>
                )}

                {/* Phase 3: Review */}
                {phase === 'review' && researchData && (
                    <div className="animate-in fade-in slide-in-from-bottom-4 duration-700">
                        <div className="flex items-center justify-between mb-8">
                            <div>
                                <h2 className="text-3xl font-bold mb-2">Research Complete</h2>
                                <p className="text-slate-400">Review the AI's findings. Approve to start building, or request changes.</p>
                            </div>
                            <button
                                onClick={handlePlan}
                                className="bg-emerald-500 hover:bg-emerald-600 text-white px-6 py-3 rounded-xl font-bold flex items-center gap-2 transition-all shadow-lg shadow-emerald-500/20"
                            >
                                Approve & Build
                                <ArrowRight size={20} />
                            </button>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                            {/* Refined Idea - Spans Full Width */}
                            <div className="lg:col-span-3 bg-slate-900 border border-indigo-500/30 rounded-2xl p-6 relative overflow-hidden">
                                <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-500/10 blur-3xl rounded-full translate-x-1/2 -translate-y-1/2"></div>
                                <h3 className="text-lg font-semibold text-indigo-400 flex items-center gap-2 mb-4">
                                    <Lightbulb size={20} />
                                    Refined Product Idea
                                </h3>
                                <p className="text-slate-200 text-lg leading-relaxed relative z-10">
                                    {researchData.refinedIdea}
                                </p>
                            </div>

                            {/* Opportunities */}
                            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
                                <h3 className="text-lg font-semibold text-emerald-400 flex items-center gap-2 mb-4">
                                    <CheckCircle size={20} />
                                    Opportunities
                                </h3>
                                <ul className="space-y-3">
                                    {researchData.opportunities.map((item, i) => (
                                        <li key={i} className="flex gap-3 text-slate-300">
                                            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-2 shrink-0" />
                                            <span className="text-sm">{item}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>

                            {/* Improvements */}
                            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
                                <h3 className="text-lg font-semibold text-cyan-400 flex items-center gap-2 mb-4">
                                    <Edit3 size={20} />
                                    Suggested Features
                                </h3>
                                <ul className="space-y-3">
                                    {researchData.suggestedImprovements.map((item, i) => (
                                        <li key={i} className="flex gap-3 text-slate-300">
                                            <div className="w-1.5 h-1.5 rounded-full bg-cyan-500 mt-2 shrink-0" />
                                            <span className="text-sm">{item}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>

                            {/* Failure Points */}
                            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
                                <h3 className="text-lg font-semibold text-red-400 flex items-center gap-2 mb-4">
                                    <AlertTriangle size={20} />
                                    Risk / Failure Points
                                </h3>
                                <ul className="space-y-3">
                                    {researchData.failurePoints.map((item, i) => (
                                        <li key={i} className="flex gap-3 text-slate-300">
                                            <div className="w-1.5 h-1.5 rounded-full bg-red-500 mt-2 shrink-0" />
                                            <span className="text-sm">{item}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>

                            {/* Feedback Input */}
                            <div className="lg:col-span-3 bg-slate-900/50 border border-slate-800 rounded-2xl p-6 flex flex-col sm:flex-row gap-4 items-center">
                                <input
                                    type="text"
                                    value={feedback}
                                    onChange={(e) => setFeedback(e.target.value)}
                                    placeholder="Not quite right? Ask the AI to change the focus, add a feature, or simplify..."
                                    className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-slate-200 outline-none focus:border-indigo-500 transition-colors w-full"
                                />
                                <button
                                    onClick={() => handleResearch(true)}
                                    disabled={!feedback.trim()}
                                    className="bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white px-6 py-3 rounded-xl font-medium flex items-center gap-2 transition-all whitespace-nowrap w-full sm:w-auto"
                                >
                                    <RefreshCw size={18} />
                                    Refine Idea
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Phase 4: Execution / Build Guide */}
                {phase === 'execution' && planData && (
                    <div className="h-[calc(100vh-140px)] flex flex-col md:flex-row gap-6 animate-in fade-in slide-in-from-bottom-4 duration-700">

                        {/* Sidebar: Step List */}
                        <div className="w-full md:w-1/3 flex flex-col bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden h-full">
                            <div className="p-4 border-b border-slate-800 bg-slate-800/50">
                                <h3 className="font-bold text-lg flex items-center gap-2">
                                    <Terminal size={18} className="text-indigo-400" />
                                    Development Plan
                                </h3>
                            </div>
                            <div className="flex-1 overflow-y-auto p-4 space-y-2 custom-scrollbar">
                                {planData.map((step, index) => {
                                    const isCompleted = completedSteps.includes(index);
                                    const isActive = activeStepIndex === index;

                                    return (
                                        <button
                                            key={index}
                                            onClick={() => setActiveStepIndex(index)}
                                            className={`w-full text-left p-4 rounded-xl transition-all border flex items-start gap-3 group
                        ${isActive
                                                    ? 'bg-indigo-500/10 border-indigo-500/50 shadow-inner'
                                                    : 'bg-slate-900/50 border-slate-800 hover:border-slate-700'}
                      `}
                                        >
                                            <div
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    toggleStepCompletion(index);
                                                }}
                                                className={`mt-0.5 shrink-0 w-5 h-5 rounded-full border flex items-center justify-center cursor-pointer transition-colors
                          ${isCompleted
                                                        ? 'bg-emerald-500 border-emerald-500 text-white'
                                                        : 'border-slate-600 group-hover:border-slate-400'}
                        `}
                                            >
                                                {isCompleted && <CheckCircle size={12} />}
                                            </div>
                                            <div>
                                                <div className={`text-sm font-bold mb-1 ${isActive ? 'text-indigo-300' : (isCompleted ? 'text-slate-400 line-through' : 'text-slate-200')}`}>
                                                    Step {index + 1}: {step.title}
                                                </div>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Main Area: Step Details */}
                        <div className="w-full md:w-2/3 bg-slate-900 border border-slate-800 rounded-2xl flex flex-col h-full overflow-hidden relative">

                            {/* Confetti effect when done */}
                            {completedSteps.length === planData.length && (
                                <div className="absolute inset-0 pointer-events-none flex items-center justify-center z-50 bg-slate-950/80 backdrop-blur-sm">
                                    <div className="text-center p-8 bg-slate-900 border border-emerald-500/30 rounded-2xl shadow-2xl">
                                        <div className="w-20 h-20 bg-emerald-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
                                            <Play size={40} className="text-emerald-400 ml-2" />
                                        </div>
                                        <h2 className="text-3xl font-bold text-white mb-2">Build Complete!</h2>
                                        <p className="text-slate-400 mb-6">You've successfully completed all steps to build your app.</p>
                                        <button onClick={() => window.location.reload()} className="bg-indigo-500 hover:bg-indigo-600 text-white px-6 py-2 rounded-lg font-medium">
                                            Start New Project
                                        </button>
                                    </div>
                                </div>
                            )}

                            <div className="p-6 border-b border-slate-800 bg-slate-800/30 flex items-center justify-between">
                                <div>
                                    <div className="text-indigo-400 text-sm font-bold tracking-wider mb-1 uppercase">
                                        Execution Step {activeStepIndex + 1} of {planData.length}
                                    </div>
                                    <h2 className="text-2xl font-bold text-slate-100">
                                        {planData[activeStepIndex]?.title}
                                    </h2>
                                </div>
                                <button
                                    onClick={() => toggleStepCompletion(activeStepIndex)}
                                    className={`px-4 py-2 rounded-lg font-medium text-sm flex items-center gap-2 transition-colors
                    ${completedSteps.includes(activeStepIndex)
                                            ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                                            : 'bg-emerald-500 text-white hover:bg-emerald-600'}
                  `}
                                >
                                    {completedSteps.includes(activeStepIndex) ? 'Mark Incomplete' : 'Complete Step'}
                                    {!completedSteps.includes(activeStepIndex) && <ChevronRight size={16} />}
                                </button>
                            </div>

                            <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
                                <div className="mb-8">
                                    <h3 className="text-lg font-semibold text-slate-200 mb-2 border-b border-slate-800 pb-2">Description</h3>
                                    <p className="text-slate-400 leading-relaxed text-lg">
                                        {planData[activeStepIndex]?.description}
                                    </p>
                                </div>

                                <div>
                                    <h3 className="text-lg font-semibold text-slate-200 mb-2 border-b border-slate-800 pb-2">Execution & Code</h3>
                                    <FormattedText text={planData[activeStepIndex]?.codeSnippets} />
                                </div>
                                <div ref={endRef} />
                            </div>
                        </div>

                    </div>
                )}

            </main>

            {/* Global styles for custom scrollbar */}
            <style dangerouslySetInnerHTML={{
                __html: `
        .custom-scrollbar::-webkit-scrollbar {
          width: 8px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: rgba(30, 41, 59, 0.5);
          border-radius: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(71, 85, 105, 0.8);
          border-radius: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(100, 116, 139, 1);
        }
      `}} />
        </div>
    );
}