import { useState, useEffect, useRef } from 'react';

// Extend the global window object with browser-prefixed SpeechRecognition
declare global {
    interface Window {
        SpeechRecognition: any;
        webkitSpeechRecognition: any;
    }
}

interface SpeechRecognitionHookProps {
    onError?: (error: string) => void;
    onEnd?: () => void;
}

export const useSpeechRecognition = ({ onError, onEnd }: SpeechRecognitionHookProps = {}) => {
    const [isListening, setIsListening] = useState(false);
    const [transcript, setTranscript] = useState('');
    const recognitionRef = useRef<any>(null);

    useEffect(() => {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognition) {
            console.warn('이 브라우저에서는 음성 인식을 지원하지 않습니다.');
            onError?.('not-supported');
            return;
        }

        const recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.lang = 'ko-KR';
        recognition.interimResults = false;

        recognition.onstart = () => {
            setIsListening(true);
        };

        recognition.onend = () => {
            setIsListening(false);
            onEnd?.();
        };
        
        recognition.onresult = (event: any) => {
            const currentTranscript = event.results[0][0].transcript;
            setTranscript(currentTranscript);
        };
        
        recognition.onerror = (event: any) => {
            console.error('Speech recognition error:', event.error);
            onError?.(event.error);
        };
        
        recognition.onnomatch = () => {
            onError?.('no-match');
        };
        
        recognitionRef.current = recognition;

    }, [onError, onEnd]);

    const startListening = () => {
        if (recognitionRef.current && !isListening) {
            setTranscript('');
            recognitionRef.current.start();
        }
    };

    const stopListening = () => {
        if (recognitionRef.current && isListening) {
            recognitionRef.current.stop();
        }
    };
    
    return {
        isListening,
        transcript,
        startListening,
        stopListening,
    };
};
