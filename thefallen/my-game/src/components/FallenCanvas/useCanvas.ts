import { useEffect, useRef } from 'react';
import { drawBackground } from './drawBackground';
import { drawCharacter, CHARACTER_POSITION } from './drawCharacter';

export function useCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const background = new Image();
    const character = new Image();
    const draw = () => {
      drawBackground(ctx, canvas.width, canvas.height, background.naturalWidth ? background : null);
      drawCharacter(ctx, CHARACTER_POSITION, character.naturalWidth ? character : null);
    };
    background.onload = character.onload = draw;
    background.src = import.meta.env.BASE_URL + 'background.jpg';
    character.src = import.meta.env.BASE_URL + 'pers1.png';
    draw();
    return () => { background.onload = character.onload = null; };
  }, []);
  return ref;
}
