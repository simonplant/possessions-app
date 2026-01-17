'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { Send, Search, Package, MapPin, DollarSign, BarChart3, ExternalLink } from 'lucide-react';
import { logError } from '@/lib/error-logger';

interface ItemLink {
  itemId: string;
  itemName: string;
  url: string;
}

type Message = {
  role: 'user' | 'assistant';
  content: string;
  toolsUsed?: string[];
  itemLinks?: ItemLink[];
};

export default function ChatPage() {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      content:
        "Hi! I'm your inventory assistant. I can search your possessions, find items by location, and give you summaries of what you own.\n\nTry asking me:\n• Where is my [item name]?\n• What's in the garage?\n• Give me a summary of my inventory\n• Show me all items worth more than $100",
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userMessage = input.trim();
    setInput('');
    setLoading(true);

    // Add user message to chat
    const newMessages: Message[] = [...messages, { role: 'user', content: userMessage }];
    setMessages(newMessages);

    try {
      // Build conversation history for Claude (exclude first welcome message)
      const conversationHistory = newMessages.slice(1).map((msg) => ({
        role: msg.role,
        content: msg.content,
      }));

      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMessage,
          conversationHistory,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to get response');
      }

      const { data } = await response.json();

      // Add assistant response with tools used and item links
      setMessages([
        ...newMessages,
        {
          role: 'assistant',
          content: data.message,
          toolsUsed: data.toolsUsed,
          itemLinks: data.itemLinks,
        },
      ]);
    } catch (error) {
      logError(error, { componentName: 'ChatPage', userAction: 'sendMessage' });
      setMessages([
        ...newMessages,
        {
          role: 'assistant',
          content: 'Sorry, I encountered an error. Please try again.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const quickActions = [
    { icon: Search, label: "Where's my camping gear?", query: 'Where is my camping gear?' },
    { icon: Package, label: "What's in storage?", query: 'What items are in storage?' },
    {
      icon: MapPin,
      label: 'Items by location',
      query: "List all my properties and what's in each",
    },
    { icon: DollarSign, label: 'Total value', query: "What's the total value of all my items?" },
    { icon: BarChart3, label: 'Inventory summary', query: 'Give me a summary of my inventory' },
  ];

  const getToolIcon = (toolName: string) => {
    switch (toolName) {
      case 'search_items':
        return '🔍';
      case 'get_item_details':
        return '📋';
      case 'list_properties':
        return '🏠';
      case 'list_locations':
        return '📍';
      case 'list_containers':
        return '📦';
      case 'get_items_in_location':
        return '📂';
      case 'get_inventory_summary':
        return '📊';
      default:
        return '⚙️';
    }
  };

  const formatToolName = (toolName: string) => {
    return toolName
      .split('_')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)]">
      <div className="mb-4">
        <h1 className="text-3xl font-bold text-gray-900">Ask About Your Stuff</h1>
        <p className="mt-2 text-gray-600">
          Natural language search powered by AI with real-time inventory lookup
        </p>
      </div>

      {/* Chat Messages */}
      <div className="flex-1 bg-white shadow rounded-lg overflow-hidden flex flex-col">
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map((message, index) => (
            <div
              key={index}
              className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-3xl rounded-2xl px-4 py-3 ${
                  message.role === 'user' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-900'
                }`}
              >
                <div className="flex items-start space-x-3">
                  <div
                    className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${
                      message.role === 'user' ? 'bg-blue-500' : 'bg-gray-200'
                    }`}
                  >
                    <span className="text-sm">{message.role === 'user' ? '👤' : '🤖'}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm whitespace-pre-wrap">{message.content}</p>

                    {/* Item Links for Navigation */}
                    {message.itemLinks && message.itemLinks.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-gray-200">
                        <p className="text-xs text-gray-500 mb-2">View items:</p>
                        <div className="flex flex-wrap gap-2">
                          {message.itemLinks.slice(0, 5).map((link) => (
                            <Link
                              key={link.itemId}
                              href={link.url}
                              className="inline-flex items-center px-3 py-1.5 bg-blue-50 hover:bg-blue-100 rounded-lg text-xs text-blue-700 border border-blue-200 transition-colors"
                            >
                              <Package className="w-3 h-3 mr-1.5" />
                              {link.itemName}
                              <ExternalLink className="w-3 h-3 ml-1.5 opacity-50" />
                            </Link>
                          ))}
                          {message.itemLinks.length > 5 && (
                            <span className="inline-flex items-center px-2 py-1 text-xs text-gray-500">
                              +{message.itemLinks.length - 5} more
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Tools Used Indicator */}
                    {message.toolsUsed && message.toolsUsed.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-gray-200">
                        <p className="text-xs text-gray-500 mb-2">Tools used:</p>
                        <div className="flex flex-wrap gap-2">
                          {[...new Set(message.toolsUsed)].map((tool, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center px-2 py-1 bg-white rounded-full text-xs text-gray-600 border border-gray-200"
                            >
                              <span className="mr-1">{getToolIcon(tool)}</span>
                              {formatToolName(tool)}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex justify-start">
              <div className="max-w-3xl rounded-2xl px-4 py-3 bg-gray-100">
                <div className="flex items-center space-x-3">
                  <div className="flex-shrink-0 w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center">
                    <span className="text-sm">🤖</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="text-sm text-gray-500">Searching your inventory</span>
                    <div className="flex space-x-1">
                      <div
                        className="w-2 h-2 bg-blue-400 rounded-full animate-bounce"
                        style={{ animationDelay: '0ms' }}
                      ></div>
                      <div
                        className="w-2 h-2 bg-blue-400 rounded-full animate-bounce"
                        style={{ animationDelay: '150ms' }}
                      ></div>
                      <div
                        className="w-2 h-2 bg-blue-400 rounded-full animate-bounce"
                        style={{ animationDelay: '300ms' }}
                      ></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Quick Actions - Show only when no conversation */}
        {messages.length === 1 && (
          <div className="px-4 py-3 border-t border-gray-100 bg-gray-50">
            <p className="text-xs text-gray-500 mb-2">Quick actions:</p>
            <div className="flex flex-wrap gap-2">
              {quickActions.map((action, idx) => (
                <button
                  key={idx}
                  onClick={() => setInput(action.query)}
                  className="inline-flex items-center px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-700 hover:bg-gray-50 hover:border-gray-300 transition-colors"
                >
                  <action.icon className="w-4 h-4 mr-2 text-gray-400" />
                  {action.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Input Form */}
        <div className="border-t border-gray-200 p-4 bg-white">
          <form onSubmit={handleSubmit} className="flex space-x-3">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about your possessions..."
              disabled={loading}
              className="flex-1 px-4 py-3 border border-gray-300 rounded-xl text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-100"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="px-6 py-3 bg-blue-600 text-white rounded-xl hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? (
                <span className="flex items-center">
                  <svg
                    className="animate-spin -ml-1 mr-2 h-4 w-4 text-white"
                    fill="none"
                    viewBox="0 0 24 24"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    ></circle>
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    ></path>
                  </svg>
                  <span>...</span>
                </span>
              ) : (
                <Send className="w-5 h-5" />
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
