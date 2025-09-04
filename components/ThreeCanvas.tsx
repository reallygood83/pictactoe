// This is a large component due to the significant amount of Three.js logic being ported.
// It is intentionally kept in one file to maintain proximity to the original vanilla JS structure.
import React, { useRef, useEffect, useImperativeHandle, forwardRef } from 'react';
import type { AnimationState } from '../types';
declare const THREE: any;

const IMAGE_FRAME_SHADER_VERT = `
    varying vec2 vUv;
    void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
`;

// Reverted to a simpler, more stable dissolve shader
const IMAGE_FRAME_SHADER_FRAG = `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uTexture;
    uniform float uProgress;
    uniform float uEdge;
    uniform float uTime;
    uniform float uNoiseScale;
    uniform sampler2D uNoiseTex;

    // 3D Perlin noise function
    vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
    vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

    float snoise(vec3 v) {
        const vec2 C = vec2(1.0/6.0, 1.0/3.0);
        const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
        vec3 i = floor(v + dot(v, C.yyy));
        vec3 x0 = v - i + dot(i, C.xxx);
        vec3 g = step(x0.yzx, x0.xyz);
        vec3 l = 1.0 - g;
        vec3 i1 = min(g.xyz, l.zxy);
        vec3 i2 = max(g.xyz, l.zxy);
        vec3 x1 = x0 - i1 + C.xxx;
        vec3 x2 = x0 - i2 + C.yyy;
        vec3 x3 = x0 - D.yyy;
        i = mod289(i);
        vec4 p = permute(permute(permute(
            i.z + vec4(0.0, i1.z, i2.z, 1.0))
            + i.y + vec4(0.0, i1.y, i2.y, 1.0))
            + i.x + vec4(0.0, i1.x, i2.x, 1.0));
        float n_ = 0.142857142857;
        vec3 ns = n_ * D.wyz - D.xzx;
        vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
        vec4 x_ = floor(j * ns.z);
        vec4 y_ = floor(j - 7.0 * x_);
        vec4 x = x_ * ns.x + ns.yyyy;
        vec4 y = y_ * ns.x + ns.yyyy;
        vec4 h = 1.0 - abs(x) - abs(y);
        vec4 b0 = vec4(x.xy, y.xy);
        vec4 b1 = vec4(x.zw, y.zw);
        vec4 s0 = floor(b0) * 2.0 + 1.0;
        vec4 s1 = floor(b1) * 2.0 + 1.0;
        vec4 sh = -step(h, vec4(0.0));
        vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
        vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
        vec3 p0 = vec3(a0.xy, h.x);
        vec3 p1 = vec3(a0.zw, h.y);
        vec3 p2 = vec3(a1.xy, h.z);
        vec3 p3 = vec3(a1.zw, h.w);
        vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
        p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
        vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
        m = m * m;
        return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
    }

    void main() {
        vec4 tex = texture2D(uTexture, vUv);

        vec3 noiseCoord = vec3(vUv * uNoiseScale, uTime * 0.15);
        float noiseValue = snoise(noiseCoord) * 0.5 + 0.5;
        float texNoise = texture2D(uNoiseTex, vUv * uNoiseScale * 0.5 + vec2(uTime * 0.05)).r;
        noiseValue = mix(noiseValue, texNoise, 0.4);

        float dissolveThreshold = uProgress;
        float edgeStart = dissolveThreshold - uEdge;
        float edgeEnd = dissolveThreshold + uEdge;

        if (noiseValue < edgeStart) {
            discard;
        }

        float edgeFactor = 0.0;
        if (noiseValue >= edgeStart && noiseValue <= edgeEnd) {
            edgeFactor = 1.0 - abs((noiseValue - dissolveThreshold) / uEdge);
        }

        vec3 edgeColor = vec3(0.4, 0.8, 1.0); // Cyan-blue edge
        vec3 glowColor = vec3(1.0, 0.6, 0.9); // Pink-purple glow
        vec3 finalEdgeColor = mix(edgeColor, glowColor, edgeFactor * 0.5);

        vec3 color = tex.rgb;
        color = mix(color, finalEdgeColor, edgeFactor * 0.7); // Mix with original
        color += finalEdgeColor * pow(edgeFactor, 2.0) * 1.5; // Additive glow for bloom
        
        float alpha = smoothstep(edgeStart, edgeEnd, noiseValue) * tex.a;
        
        gl_FragColor = vec4(color, alpha);
    }
`;


export const ThreeCanvas = forwardRef<any, { animationState: AnimationState }>(({ animationState }, ref) => {
    const mountRef = useRef<HTMLDivElement>(null);
    const stateRef = useRef({
        renderer: null as any,
        scene: null as any,
        camera: null as any,
        shaderMat: null as any,
        frameMesh: null as any,
        bloomComposer: null as any,
        animationFrameId: 0,
        targetRot: new THREE.Vector2(0, 0),
        currentRot: new THREE.Vector2(0, 0),
        noiseCanvas: document.createElement('canvas'),
        noiseCtx: null as CanvasRenderingContext2D | null,
    }).current;
    
    stateRef.noiseCtx = stateRef.noiseCanvas.getContext('2d');

    const animateDissolveTo = (target: number, durationSec: number = 0.3) => {
        return new Promise<void>((resolve) => {
            if (!stateRef.shaderMat) {
                resolve();
                return;
            }
            const start = stateRef.shaderMat.uniforms.uProgress.value;
            const delta = target - start;
            const startTime = performance.now();

            const step = (t: number) => {
                const e = Math.min(1, (t - startTime) / (durationSec * 1000));
                stateRef.shaderMat.uniforms.uProgress.value = start + delta * e;
                if (e < 1) {
                    requestAnimationFrame(step);
                } else {
                    resolve();
                }
            };
            requestAnimationFrame(step);
        });
    };
    
    const clearParticles = () => {
        // No-op function for API compatibility, as particles have been removed.
    };

    useImperativeHandle(ref, () => ({
        animateDissolveTo,
        clearParticles,
    }));
    
    useEffect(() => {
        const mount = mountRef.current;
        if (!mount) return;

        const initThree = () => {
            stateRef.scene = new THREE.Scene();
            stateRef.camera = new THREE.PerspectiveCamera(60, mount.clientWidth / mount.clientHeight, 0.1, 2000);
            stateRef.camera.position.z = 10;
            
            stateRef.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
            stateRef.renderer.setPixelRatio(window.devicePixelRatio);
            stateRef.renderer.setSize(mount.clientWidth, mount.clientHeight);
            stateRef.renderer.setClearColor(0x000000, 0);
            mount.appendChild(stateRef.renderer.domElement);
            
            buildNoiseTexture(256, stateRef.noiseCanvas, stateRef.noiseCtx);
            const noiseTex = new THREE.CanvasTexture(stateRef.noiseCanvas);
            noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
            noiseTex.needsUpdate = true;
            
            stateRef.shaderMat = new THREE.ShaderMaterial({
                uniforms: {
                    uTexture: { value: null },
                    uProgress: { value: 1.0 },
                    uTime: { value: 0.0 },
                    uEdge: { value: 0.08 },
                    uNoiseScale: { value: 2.5 },
                    uResolution: { value: new THREE.Vector2(mount.clientWidth, mount.clientHeight) },
                    uNoiseTex: { value: noiseTex },
                },
                vertexShader: IMAGE_FRAME_SHADER_VERT,
                fragmentShader: IMAGE_FRAME_SHADER_FRAG,
                transparent: true,
                side: THREE.DoubleSide,
            });

            const geo = new THREE.PlaneGeometry(1, 1, 1, 1);
            stateRef.frameMesh = new THREE.Mesh(geo, stateRef.shaderMat);
            stateRef.scene.add(stateRef.frameMesh);
            
            createOuterSpace(stateRef.scene);

            const renderPass = new THREE.RenderPass(stateRef.scene, stateRef.camera);
            const bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(mount.clientWidth, mount.clientHeight), 1.0, 0.4, 1.0); // 역치를 1.0으로 수정
            stateRef.bloomComposer = new THREE.EffectComposer(stateRef.renderer);
            stateRef.bloomComposer.addPass(renderPass);
            stateRef.bloomComposer.addPass(bloomPass);

            animate();
        };

        const animate = () => {
            stateRef.animationFrameId = requestAnimationFrame(animate);
            if (!stateRef.renderer || !stateRef.scene || !stateRef.camera) return;

            const time = performance.now();
            if (stateRef.shaderMat) stateRef.shaderMat.uniforms.uTime.value = time * 0.001;
            
            const ROTATION_LERP = 0.08;
            stateRef.currentRot.x += (stateRef.targetRot.x - stateRef.currentRot.x) * ROTATION_LERP;
            stateRef.currentRot.y += (stateRef.targetRot.y - stateRef.currentRot.y) * ROTATION_LERP;
            if(stateRef.frameMesh) {
                stateRef.frameMesh.rotation.x = stateRef.currentRot.x;
                stateRef.frameMesh.rotation.y = stateRef.currentRot.y;
            }

            if (stateRef.bloomComposer) {
                stateRef.bloomComposer.render();
            }
        };
        
        const onResize = () => {
             if (!stateRef.renderer || !stateRef.camera || !mountRef.current) return;
             const { clientWidth, clientHeight } = mountRef.current;
             stateRef.camera.aspect = clientWidth / clientHeight;
             stateRef.camera.updateProjectionMatrix();
             stateRef.renderer.setSize(clientWidth, clientHeight);
             if (stateRef.bloomComposer) stateRef.bloomComposer.setSize(clientWidth, clientHeight);
             if (stateRef.shaderMat) stateRef.shaderMat.uniforms.uResolution.value.set(clientWidth, clientHeight);
        };

        const onMouseMove = (e: MouseEvent) => {
            const MAX_TILT = 0.18;
            const nx = (e.clientX / window.innerWidth) * 2 - 1;
            const ny = (e.clientY / window.innerHeight) * 2 - 1;
            stateRef.targetRot.set(ny * MAX_TILT, nx * MAX_TILT);
        };

        const onMouseLeave = () => {
            stateRef.targetRot.set(0, 0);
        };
        
        initThree();
        window.addEventListener('resize', onResize);
        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseleave', onMouseLeave);

        return () => {
            window.removeEventListener('resize', onResize);
            window.removeEventListener('mousemove', onMouseMove);
            window.removeEventListener('mouseleave', onMouseLeave);
            cancelAnimationFrame(stateRef.animationFrameId);
            if (stateRef.renderer && mount) {
                mount.removeChild(stateRef.renderer.domElement);
                stateRef.renderer.dispose();
            }
        };
    }, []); 

    useEffect(() => {
        if (animationState.state === 'resolve' && animationState.dataUrl) {
            setTextureFromDataUrl(animationState.dataUrl, !!animationState.fromDissolved);
        }
    }, [animationState]);


    const setTextureFromDataUrl = async (dataUrl: string, shouldStartDissolved: boolean) => {
        try {
            const img = new Image();
            img.src = dataUrl;
            await img.decode();

            const tex = new THREE.Texture(img);
            tex.needsUpdate = true;
            
            if (stateRef.shaderMat) {
                stateRef.shaderMat.uniforms.uTexture.value = tex;
                if(shouldStartDissolved) {
                    stateRef.shaderMat.uniforms.uProgress.value = 1.0;
                }
            }
            
            fitFrameToTexture(tex);

            if (shouldStartDissolved || (stateRef.shaderMat && stateRef.shaderMat.uniforms.uProgress.value >= 0.99)) {
                 await animateDissolveTo(0.0, 1.8);
            }
        } catch (error) {
            console.error("이미지 텍스처를 로드하는데 실패했습니다:", error);
        }
    };

    const fitFrameToTexture = (tex: any) => {
        const img = tex.image;
        if (!img || !img.width || !img.height || !stateRef.frameMesh) return;
        const IMAGE_FRAME_HEIGHT = 7;
        const aspect = img.width / img.height;
        const height = IMAGE_FRAME_HEIGHT;
        const width = height * aspect;
        stateRef.frameMesh.geometry.dispose();
        stateRef.frameMesh.geometry = new THREE.PlaneGeometry(width, height, 1, 1);
    };

    return <div ref={mountRef} className="absolute inset-0" />;
});


function buildNoiseTexture(size: number, canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D | null) {
    if (!ctx) return;
    canvas.width = canvas.height = size;
    const p = new Uint8Array(512);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 0; i < 256; i++) { const j = (Math.random()*256)|0; const t = p[i]; p[i]=p[j]; p[j]=t; }
    for (let i = 0; i < 256; i++) p[i+256]=p[i];
    function fade(t: number){ return t*t*t*(t*(t*6.0-15.0)+10.0); }
    function lerp(a: number,b: number,t: number){ return a + t*(b-a); }
    function grad(hash: number,x: number,y: number){ const h = hash & 3; const u = h<2?x:y; const v = h<2?y:x; return ((h&1)?-u:u)+((h&2)?-2.0*v:2.0*v); }
    function perlin2(x: number,y: number){
        const X = Math.floor(x)&255, Y = Math.floor(y)&255;
        const xf = x - Math.floor(x), yf = y - Math.floor(y);
        const tl = p[p[X]+Y], tr = p[p[X+1]+Y], bl = p[p[X]+Y+1], br = p[p[X+1]+Y+1];
        const u = fade(xf), v = fade(yf);
        const x1 = lerp(grad(tl, xf, yf), grad(tr, xf-1.0, yf), u);
        const x2 = lerp(grad(bl, xf, yf-1.0), grad(br, xf-1.0, yf-1.0), u);
        return (lerp(x1,x2,v)+1.0)/2.0;
    }
    const img = ctx.createImageData(size, size);
    for (let y=0;y<size;y++){
        for (let x=0;x<size;x++){
            const i = (y*size+x)*4;
            let n=0, amp=1, freq=1, norm=0;
            for (let o=0;o<4;o++) { n += perlin2(x/64*freq, y/64*freq)*amp; norm += amp; amp*=0.5; freq*=2.0; }
            n/=norm; const v = Math.max(0,Math.min(255, Math.floor(n*255)));
            img.data[i]=img.data[i+1]=img.data[i+2]=v; img.data[i+3]=255;
        }
    }
    ctx.putImageData(img,0,0);
}

function createOuterSpace(scene: any) {
    const starCount = 15000;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const sizes = new Float32Array(starCount);
    const geo = new THREE.BufferGeometry();

    for (let i = 0; i < starCount; i++) {
        const i3 = i * 3;
        const radius = 200 + Math.random() * 800;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        positions[i3] = radius * Math.sin(phi) * Math.cos(theta);
        positions[i3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
        positions[i3 + 2] = radius * Math.cos(phi);
        
        const colorChoice = Math.random();
        if (colorChoice < 0.7) { // White
            colors[i3] = 1.0; colors[i3 + 1] = 1.0; colors[i3 + 2] = 1.0;
        } else if (colorChoice < 0.85) { // Blue
            colors[i3] = 0.7; colors[i3 + 1] = 0.8; colors[i3 + 2] = 1.0;
        } else { // Yellow
            colors[i3] = 1.0; colors[i3 + 1] = 0.9; colors[i3 + 2] = 0.7;
        }
        sizes[i] = Math.random() * 3.0 + 0.5;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    
    const mat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 } },
        vertexShader: `
            attribute float size;
            varying vec3 vColor;
            void main() {
                vColor = color;
                vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
                gl_PointSize = size * (300.0 / -mvPosition.z);
                gl_Position = projectionMatrix * mvPosition;
            }
        `,
        fragmentShader: `
            varying vec3 vColor;
            void main() {
                float r = length(gl_PointCoord.xy - vec2(0.5));
                if (r > 0.5) discard;
                float intensity = 1.0 - smoothstep(0.0, 0.5, r);
                intensity = pow(intensity, 2.0);
                // Make the star core brighter than 1.0 to be picked up by the bloom pass
                vec3 finalColor = vColor * intensity * 1.5; 
                gl_FragColor = vec4(finalColor, intensity);
            }
        `,
        transparent: true,
        vertexColors: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    });

    const stars = new THREE.Points(geo, mat);
    scene.add(stars);
}