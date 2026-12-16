import { useState, useRef, useEffect } from "react";
import { MessageCircle, X, Send, Sparkles, ChefHat } from "lucide-react";
import { GoogleGenerativeAI } from "@google/generative-ai";

export default function TasteBot({ menuItems = [], isOpen, onClose, hasProAccess = true }) {
    const [messages, setMessages] = useState([
        { 
            id: 1, 
            role: "assistant", 
            text: "Hello! I'm the ScanDine AI Concierge. How can I assist you with your order today?" 
        }
    ]);
    const [input, setInput] = useState("");
    const [isTyping, setIsTyping] = useState(false);
    const messagesEndRef = useRef(null);

    useEffect(() => {
        console.log("TasteBot Component Mounted!", { isOpen, messagesLength: messages.length });
    }, []);

    // Auto-scroll to bottom
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages]);

    const handleSendMessage = async (e) => {
        e.preventDefault();
        if (!input.trim()) return;

        const userMsg = input.trim();
        const newMessages = [...messages, { id: Date.now(), role: "user", text: userMsg }];
        
        setMessages(newMessages);
        setInput("");
        setIsTyping(true);

        try {
            // Check for API Key
            const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
            
            if (!apiKey) {
                // MOCK FALLBACK MODE
                setTimeout(() => {
                    const availableItems = menuItems.filter(m => m.is_available !== false);
                    let recommendedMsg = "I'm having trouble checking the menu right now.";
                    
                    if (availableItems.length > 0) {
                        // Pick a random available item
                        const item = availableItems[Math.floor(Math.random() * availableItems.length)];
                        recommendedMsg = `Since I'm running in demo mode without an API key, I'll just blindly guess your vibe! You should definitely check out the **${item.name}** for ${item.price}. It's basically a crowd favorite in the ${item.category || 'menu'} category!`;
                    }
                    
                    setMessages([
                        ...newMessages, 
                        { id: Date.now(), role: "assistant", text: recommendedMsg }
                    ]);
                    setIsTyping(false);
                }, 1500);
                return;
            }

            // GEMINI API MODE
            const genAI = new GoogleGenerativeAI(apiKey);
            
            // Get active menu items for context
            const activeMenuItems = menuItems.filter(m => m.is_available !== false);

            const prompt = `You are the 'ScanDine AI Concierge'. Your only job is to suggest dishes from the provided Menu JSON.
Rules:
- ONLY suggest items from the JSON list.
- If the user asks for something not on the menu, politely say we don't have it and suggest the closest alternative.
- Keep responses under 3 sentences.
- If they mention a budget, ensure the total of your suggestions is within that budget.

Menu Data:
${JSON.stringify(activeMenuItems, null, 2)}

The customer says: "${userMsg}"`;

            let aiResponse = "";
            try {
                // Primary high-quality model
                const model = genAI.getGenerativeModel({ model: "gemini-flash-lite-latest" });
                const result = await model.generateContent(prompt);
                aiResponse = result.response.text();
            } catch (err) {
                console.warn("Primary Gemini model threw error. Attempting ultra-fast fallback...", err);
                // Fallback to the ultra-fast lite version which ignores 503 spikes normally
                const fallbackModel = genAI.getGenerativeModel({ model: "gemini-2.0-flash-lite" });
                const result = await fallbackModel.generateContent(prompt);
                aiResponse = result.response.text();
            }

            setMessages([
                ...newMessages, 
                { id: Date.now() + 1, role: "assistant", text: aiResponse }
            ]);

        } catch (error) {
            console.error("AI Error:", error);
            setMessages([
                ...newMessages, 
                { id: Date.now() + 1, role: "assistant", text: `Oops! I lost connection to the kitchen: ${error.message}` }
            ]);
        } finally {
            setIsTyping(false);
        }
    };

    if (!isOpen) return null;

    if (!hasProAccess) {
        return (
            <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/40 p-4 transition-opacity duration-300 animate-fade-in">
                <div className="w-full max-w-sm bg-white dark:bg-gray-900 rounded-3xl shadow-2xl p-8 text-center border border-gray-200 dark:border-gray-800">
                    <div className="w-16 h-16 mx-auto bg-gray-100 dark:bg-gray-800 rounded-full flex items-center justify-center mb-4">
                        <Sparkles className="w-8 h-8 text-gray-400" />
                    </div>
                    <h3 className="text-xl font-bold mb-2 text-gray-900 dark:text-white">AI Concierge Offline</h3>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-6 leading-relaxed">
                        The AI Concierge is a premium feature available on the ScanDine Pro Plan. 
                        Please contact the restaurant administration if you believe this is an error.
                    </p>
                    <button 
                        onClick={onClose}
                        className="w-full py-3 bg-gray-900 dark:bg-gray-700 text-white rounded-xl font-bold transition-all"
                    >
                        Close
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/40 p-4 transition-opacity duration-300">
            <div className="w-full max-w-sm bg-white dark:bg-gray-900 rounded-3xl shadow-2xl overflow-hidden flex flex-col animate-slide-up border border-gray-200 dark:border-gray-800" style={{ height: "600px", maxHeight: "85vh" }}>
                
                {/* Header */}
                <div className="bg-gradient-to-r from-indigo-600 to-blue-500 p-4 flex justify-between items-center text-white">
                        <div className="flex items-center gap-2">
                            <div className="bg-white/20 p-2 rounded-xl backdrop-blur-sm">
                                <ChefHat className="w-5 h-5 text-white" />
                            </div>
                            <div>
                                <h3 className="font-bold text-sm tracking-wide">ScanDine AI</h3>
                                <p className="text-[10px] text-blue-100 font-medium tracking-wider uppercase flex items-center gap-1">
                                    <Sparkles className="w-3 h-3" /> AI Concierge
                                </p>
                            </div>
                        </div>
                    <button 
                        onClick={onClose}
                        className="bg-white/10 hover:bg-white/20 p-1.5 rounded-full backdrop-blur-sm transition-colors"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Messages Area */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50 dark:bg-gray-950 scrollbar-hide">
                    {messages.map(msg => (
                        <div 
                            key={msg.id} 
                            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                        >
                            <div className={`max-w-[85%] rounded-2xl p-3 text-sm shadow-sm ${
                                msg.role === 'user' 
                                    ? 'bg-blue-600 text-white rounded-br-sm' 
                                    : 'bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200 rounded-bl-sm border border-gray-100 dark:border-gray-700'
                            }`}>
                                {/* Markdown bold formatting roughly converted using regex for display */}
                                <span dangerouslySetInnerHTML={{ 
                                    __html: msg.text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>') 
                                }} />
                            </div>
                        </div>
                    ))}
                    
                    {isTyping && (
                        <div className="flex justify-start">
                            <div className="bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-2xl rounded-bl-sm p-3 shadow-sm flex items-center gap-1">
                                <div className="w-2 h-2 bg-blue-500 rounded-full animate-bounce"></div>
                                <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '0.15s' }}></div>
                                <div className="w-2 h-2 bg-purple-500 rounded-full animate-bounce" style={{ animationDelay: '0.3s' }}></div>
                            </div>
                        </div>
                    )}
                    <div ref={messagesEndRef} />
                </div>

                {/* Input Area */}
                <form 
                    onSubmit={handleSendMessage}
                    className="p-3 bg-white dark:bg-gray-900 border-t border-gray-100 dark:border-gray-800 flex gap-2 items-center"
                >
                    <input
                        type="text"
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder="Ask for vibes or flavors..."
                        className="flex-1 bg-gray-100 dark:bg-gray-800 text-sm px-4 py-3 rounded-full focus:outline-none focus:ring-2 focus:ring-blue-500/50 dark:text-gray-100"
                    />
                    <button 
                        type="submit"
                        disabled={!input.trim() || isTyping}
                        className="bg-blue-600 text-white p-3 rounded-full hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-md"
                    >
                        <Send className="w-4 h-4" />
                    </button>
                </form>

            </div>
        </div>
    );
}
