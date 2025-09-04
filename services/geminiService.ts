// FIX: Use standard package import instead of CDN URL.
import { GoogleGenAI, Modality, GenerateContentResponse } from "@google/genai";

// FIX: Removed apiKey parameter. The API key must be sourced from process.env.
export async function editImageWithGemini(
    prompt: string,
    base64ImageData: string,
    mimeType: string,
): Promise<string | null> {
    // FIX: Initialize the AI client with the API key from environment variables as per guidelines.
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

    const response: GenerateContentResponse = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image-preview',
        // FIX: Use the more robust Content[] structure for multi-part requests.
        contents: [{
            role: "user",
            parts: [
                {
                    inlineData: {
                        data: base64ImageData,
                        mimeType: mimeType,
                    },
                },
                // FIX: Add a strong instruction to the prompt to ensure the model returns an image.
                { text: `다음 지시에 따라 이미지를 편집하고, 결과 이미지만 반환하세요. 텍스트 설명은 절대 추가하지 마세요: "${prompt}"` },
            ],
        }],
        config: {
            responseModalities: [Modality.IMAGE, Modality.TEXT],
        },
    });

    // FIX: Add more detailed error handling.
    if (response.promptFeedback?.blockReason) {
        throw new Error(`요청이 다음 이유로 차단되었습니다: ${response.promptFeedback.blockReason}`);
    }

    // Find the first image part in the response
    if (response.candidates?.[0]?.content?.parts) {
        for (const part of response.candidates[0].content.parts) {
            if (part.inlineData?.data) {
                return part.inlineData.data;
            }
        }
    }

    // If no image is found, check if the model returned text instead.
    let textResponse = '';
    if (response.candidates?.[0]?.content?.parts?.[0]?.text) {
        textResponse = ` 모델이 다음과 같이 응답했습니다: "${response.candidates[0].content.parts[0].text}"`;
    }

    throw new Error('이미지가 반환되지 않았습니다.' + textResponse);
}