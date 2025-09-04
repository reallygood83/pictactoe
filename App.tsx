import React, { useState, useRef } from 'react';
import { UI } from './components/UI';
import { ThreeCanvas } from './components/ThreeCanvas';
import { editImageWithGemini } from './services/geminiService';
import type { Message, AnimationState } from './types';

const App: React.FC = () => {
    const [prompt, setPrompt] = useState<string>('');
    const [currentDataUrl, setCurrentDataUrl] = useState<string | null>(null);
    const [isEditing, setIsEditing] = useState<boolean>(false);
    const [message, setMessage] = useState<Message | null>({ text: '시작하려면 이미지를 업로드하세요.', isError: false });
    const [animationState, setAnimationState] = useState<AnimationState>({ state: 'initial' });

    const threeCanvasRef = useRef<{
        animateDissolveTo: (target: number, durationSec: number) => Promise<void>;
        clearParticles: () => void;
    } | null>(null);

    const showMessage = (text: string, isError: boolean = false) => {
        setMessage({ text, isError });
    };

    const handleImageUpload = (file: File) => {
        const reader = new FileReader();
        reader.onload = async () => {
            const dataUrl = reader.result as string;
            setCurrentDataUrl(dataUrl);
            setAnimationState({ state: 'resolve', dataUrl });
            setPrompt('');
            showMessage('이미지가 로드되었습니다. 편집할 내용을 설명해주세요.');
        };
        reader.readAsDataURL(file);
    };

    const handleSubmit = async () => {
        if (!currentDataUrl || !prompt || isEditing) {
            return;
        }

        setIsEditing(true);
        showMessage('Gemini로 편집 중...');
        setAnimationState({ state: 'dissolve' });
        
        try {
            await threeCanvasRef.current?.animateDissolveTo(1.0, 1.8);
            
            const { mimeType, base64 } = dataUrlToParts(currentDataUrl);
            const newBase64 = await editImageWithGemini(prompt, base64, mimeType);
            
            if (!newBase64) {
                throw new Error('API에서 이미지를 반환하지 않았습니다.');
            }

            const newUrl = `data:image/png;base64,${newBase64}`;
            setCurrentDataUrl(newUrl);
            setAnimationState({ state: 'resolve', dataUrl: newUrl, fromDissolved: true });
            
            showMessage('편집 완료.');

        } catch (error) {
            console.error(error);
            const errorMessage = error instanceof Error ? error.message : '알 수 없는 오류가 발생했습니다.';
            showMessage(`편집 실패: ${errorMessage}`, true);
            setAnimationState({ state: 'resolve', dataUrl: currentDataUrl });
        } finally {
            setIsEditing(false);
            setPrompt('');
        }
    };
    
    const handleDownload = () => {
        if (!currentDataUrl) return;
        const a = document.createElement('a');
        a.href = currentDataUrl;
        a.download = '편집된-이미지.png';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    };
    
    const dataUrlToParts = (dataUrl: string) => {
        const [meta, b64] = dataUrl.split(',');
        const mimeType = meta.substring(meta.indexOf(':') + 1, meta.indexOf(';')) || 'image/png';
        return { mimeType, base64: b64 };
    };

    return (
        <div className="relative w-screen h-screen">
            <ThreeCanvas ref={threeCanvasRef} animationState={animationState} />
            <div className="absolute inset-0 z-10 p-4 flex flex-col justify-end items-center pointer-events-none">
                <UI
                    prompt={prompt}
                    setPrompt={setPrompt}
                    isEditing={isEditing}
                    isImageLoaded={!!currentDataUrl}
                    handleSubmit={handleSubmit}
                    handleImageUpload={handleImageUpload}
                    handleDownload={handleDownload}
                    message={message}
                />
            </div>
        </div>
    );
};

export default App;