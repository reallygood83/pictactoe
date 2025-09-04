
export interface Message {
  text: string;
  isError: boolean;
}

export type AnimationState = {
    state: 'initial' | 'dissolve' | 'resolve';
    dataUrl?: string | null;
    fromDissolved?: boolean;
}
