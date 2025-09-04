import React, { useRef } from 'react';
import type { Message } from '../types';

interface UIProps {
    prompt: string;
    setPrompt: (prompt: string) => void;
    isEditing: boolean;
    isImageLoaded: boolean;
    handleSubmit: () => void;
    handleImageUpload: (file: File) => void;
    handleDownload: () => void;
    message: Message | null;
}

export const UI: React.FC<UIProps> = ({
    prompt,
    setPrompt,
    isEditing,
    isImageLoaded,
    handleSubmit,
    handleImageUpload,
    handleDownload,
    message,
}) => {
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            handleImageUpload(e.target.files[0]);
        }
    };
    
    const handleLabelClick = () => {
        fileInputRef.current?.click();
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter' && !isEditing && isImageLoaded && prompt) {
            e.preventDefault();
            handleSubmit();
        }
    };
    
    return (
        <div className="w-full max-w-4xl p-4 space-y-3 bg-black/30 backdrop-blur-md rounded-2xl border border-white/10 shadow-2xl pointer-events-auto">
            <div className="flex flex-col md:flex-row w-full items-center gap-3">
                {/* Upload Button */}
                <div className="relative w-full md:w-auto flex-shrink-0">
                    <input
                        type="file"
                        id="imageUpload"
                        accept="image/*"
                        className="hidden"
                        ref={fileInputRef}
                        onChange={handleFileChange}
                        disabled={isEditing}
                    />
                    <button
                        onClick={handleLabelClick}
                        className="w-full md:w-auto text-center px-5 py-3 bg-gray-700 hover:bg-gray-600 rounded-lg text-white font-semibold transition-all duration-200 ease-in-out disabled:opacity-50 disabled:cursor-not-allowed"
                        disabled={isEditing}
                    >
                        이미지 업로드
                    </button>
                </div>

                {/* Prompt Input */}
                <div className="flex items-center w-full flex-1 min-w-0">
                    <input
                        type="text"
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="편집할 내용을 설명해주세요..."
                        className="flex-grow bg-gray-800 border border-gray-600 rounded-lg px-4 py-3 w-full focus:outline-none focus:ring-2 focus:ring-indigo-500 text-white disabled:opacity-50"
                        autoComplete="off"
                        disabled={isEditing || !isImageLoaded}
                    />
                </div>

                {/* Action Buttons */}
                <div className="flex items-center w-full md:w-auto flex-shrink-0 gap-3">
                    <button
                        onClick={handleSubmit}
                        className="w-full md:w-auto px-5 py-3 bg-indigo-600 hover:bg-indigo-500 rounded-lg text-white font-semibold transition-all duration-200 ease-in-out disabled:opacity-50 disabled:cursor-not-allowed"
                        disabled={isEditing || !isImageLoaded || !prompt}
                    >
                        이미지 편집
                    </button>
                    <button
                        onClick={handleDownload}
                        className="w-full md:w-auto px-5 py-3 bg-green-600 hover:bg-green-500 rounded-lg text-white font-semibold transition-all duration-200 ease-in-out disabled:opacity-50 disabled:cursor-not-allowed"
                        disabled={isEditing || !isImageLoaded}
                    >
                        다운로드
                    </button>
                </div>
            </div>

            <div className="flex items-center justify-between mt-1 gap-3 h-5">
                 {/* Message Box */}
                <div className={`text-sm flex-1 ${message?.isError ? 'text-red-400' : 'text-gray-400'}`}>
                    {message?.text}
                </div>

                {/* FIX: Removed API key input to comply with guidelines. */}
            </div>
        </div>
    );
};