import * as THREE from 'three';
import type { Gfx } from '../settings';

/**
 * Sonnenschatten mit echter Weichheit: dicht am Gegenstand scharf, weiter weg immer weicher.
 *
 * Statt erst nach Schattenwerfern zu suchen und danach zu verwischen, verfolgt jeder Punkt ein paar Strahlen zu
 * zufälligen Stellen der Sonnenscheibe. Die Höhe über dem Boden ist dafür in drei Schichten geteilt. Wer in einer
 * Schicht im Weg steht, zählt nur dort, und je höher die Schicht, desto weiter weicht der Strahl zur Seite aus.
 * Das Rauschen der wenigen Strahlen mittelt sich im TAA weg.
 *
 * Die Schattensuche ist teuer, aber fast überall unnötig: eine kleine Übersichtskarte (`ShadowPatch.grob`) kennt für jede
 * Gegend den nächsten und fernsten Schattenwerfer. Liegt ein Punkt sicher ganz im Licht oder ganz im Schatten, steht das
 * Ergebnis nach einem Zugriff fest, und zwar genau dasselbe. Nur an Schattenrändern laufen die Strahlen wirklich.
 *
 * Dazu ziehen Wolkenschatten über die Map. Die Zeit dafür reist im Wert `shadow.radius` mit, der sonst ungenutzt wäre.
 */
const BODY = `
  uniform highp sampler2D tGrob;
  float schattenRauschen( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
    #define SH( o ) fract( sin( dot( i + o, vec2( 41.3, 289.1 ) ) ) * 43758.5453 )
    return mix( mix( SH( vec2( 0.0 ) ), SH( vec2( 1.0, 0.0 ) ), f.x ), mix( SH( vec2( 0.0, 1.0 ) ), SH( vec2( 1.0 ) ), f.x ), f.y ); }
  float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
    vec3 c = shadowCoord.xyz / shadowCoord.w; c.z += shadowBias;
    if ( c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0 || c.z > 1.0 ) return 1.0;
    float s = 0.0; vec2 texel = 1.0 / shadowMapSize, g = textureLod( tGrob, c.xy, 0.0 ).xy;
    #if SONNE > 0
      float z1 = c.z - 1.5 / SPAN.z, z2 = c.z - 5.0 / SPAN.z;
      if ( g.x >= c.z ) s = 1.0;
      else if ( ! ( g.y < z2 || ( g.x >= z2 && g.y < z1 ) || ( g.x >= z1 && g.y < c.z ) ) ) {
      float ph = fract( interleavedGradientNoise( gl_FragCoord.xy ) + 0.618034 * floor( mod( shadowRadius * ROLL, 64.0 ) ) );
      for ( int i = 0; i < SONNE; i ++ ) {
        float r = fract( ph * 7.13 + float( i ) * 0.618034 ), a = ( float( i ) + ph ) * 2.399963 + ph * 3.7;
        vec2 dir = vec2( cos( a ), sin( a ) ) * sqrt( ( float( i ) + fract( ph * 3.31 ) ) / float( SONNE ) ), m = dir * 0.03 / SPAN.xy, e = dir * 1.3 * texel;
        vec2 o0 = c.xy + e + m * r * 1.5, o1 = c.xy + e + m * mix( 1.5, 5.0, r ), o2 = c.xy + e + m * mix( 5.0, 16.0, r );
        s += texture( shadowMap, vec3( o0, z1 ) ) - texture( shadowMap, vec3( o0, c.z ) ) + texture( shadowMap, vec3( o1, z2 ) ) - texture( shadowMap, vec3( o1, z1 ) ) + 1.0 - texture( shadowMap, vec3( o2, z2 ) );
      }
      s = clamp( 1.0 - s / float( SONNE ), 0.0, 1.0 ); }
    #else
      if ( g.x >= c.z ) s = 1.0;
      else if ( g.y >= c.z ) { float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
      for ( int i = 0; i < 5; i ++ ) s += texture( shadowMap, vec3( c.xy + vogelDiskSample( i, 5, phi ) * RAND * texel, c.z ) ) * 0.2; }
    #endif
    #ifdef WOLKEN
      if ( s > 0.0 ) { vec2 w = c.xy * SPAN.xy * 0.045 + shadowRadius * vec2( 0.05, 0.022 );
      s *= 1.0 - 0.5 * smoothstep( 0.46, 0.68, schattenRauschen( w ) * 0.65 + schattenRauschen( w * 2.3 + 7.0 ) * 0.35 ); }
    #endif
    return mix( 1.0, s, shadowIntensity );
  }
`;
let done = false;
/** Unsere Fassung in den Baukasten von three.js legen. Sie gilt nur für Materialien mit der Kennung aus `sunDefines`. */
function patch() {
  if (done) return; done = true;
  const k = THREE.ShaderChunk as unknown as Record<string, string>, s = k.shadowmap_pars_fragment, at = s.indexOf('float getShadow( sampler2DShadow');
  if (at < 0) throw new Error('three.js hat den Schatten-Shader umgebaut'); const end = s.indexOf('#elif', at);
  k.shadowmap_pars_fragment = `${s.slice(0, at)}#ifdef SONNE\n${BODY}\n#else\n${s.slice(at, end).replace('shadowRadius * texelSize', '1.5 * texelSize')}\n#endif\n${s.slice(end)}`;
  // Von der Sonne abgewandte Flächen bekommen ohnehin kein Sonnenlicht, dort muss niemand nach Schatten suchen. Laub leuchtet auch von hinten
  const l = k.lights_fragment_begin, ask = '( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap'; if (!l.includes(ask)) throw new Error('three.js hat das Sonnenlicht umgebaut');
  k.lights_fragment_begin = `#ifdef SONNE
    #ifdef USE_CLEARCOAT
      #define LACK || dot( geometryClearcoatNormal, directLight.direction ) > 0.0
    #else
      #define LACK
    #endif
    #ifdef LAUB
      #define DURCH || leaf.z > 0.0
    #else
      #define DURCH
    #endif
    #define ZUR_SONNE && ( dot( geometryNormal, directLight.direction ) > 0.0 LACK DURCH )
  #else
    #define ZUR_SONNE
  #endif
  ${l.replace(ask, '( directLight.visible && receiveShadow ZUR_SONNE ) ? getShadow( directionalShadowMap')}`;
}

/** Allen beleuchteten Materialien der Szene unsere Schatten geben. Muss vor dem Übersetzen der Shader laufen. */
export function sunShadows(sc: THREE.Scene, light: THREE.DirectionalLight, g: Gfx, sky: boolean, grob: { value: THREE.Texture }) {
  if (!g.shadows) return; patch();
  const c = light.shadow.camera, f = (n: number) => n.toFixed(3), taa = g.msaa === 1;
  const d: Record<string, string | number> = { SONNE: g.soft ? (taa ? [0, 3, 5][g.soft] : g.soft * 4) : 0, RAND: g.shadows === 3 ? '2.2' : '1.5', ROLL: taa ? '60.0' : '0.0', SPAN: `vec3(${f(c.right - c.left)},${f(c.top - c.bottom)},${f(c.far - c.near)})` };
  if (g.clouds && sky) d.WOLKEN = 1;
  const seen = new Set<THREE.Material>();
  sc.traverse((o) => { const m = (o as THREE.Mesh).material; for (const k of Array.isArray(m) ? m : m ? [m] : []) if ((k as THREE.ShaderMaterial).lights || (k as THREE.MeshStandardMaterial).isMeshStandardMaterial || (k as THREE.MeshLambertMaterial).isMeshLambertMaterial) {
    if (seen.has(k)) continue; seen.add(k); k.defines = { ...k.defines, ...d };
    const first = k.onBeforeCompile, key = Object.hasOwn(k, 'customProgramCacheKey') ? k.customProgramCacheKey : () => first.toString();
    k.customProgramCacheKey = key; k.onBeforeCompile = (s, r) => { first.call(k, s, r); s.uniforms.tGrob = grob; };
  } });
}
