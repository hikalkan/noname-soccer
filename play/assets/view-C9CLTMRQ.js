import{$n as e,$t as t,Ar as n,Br as r,Bt as i,Cr as a,Ct as o,Dt as s,Er as c,Et as l,Fr as u,Gr as d,Gt as f,Hr as p,Ht as m,Ir as h,It as g,J as _,Jn as v,Jr as y,K as b,Kr as x,Kt as S,Lr as C,Mr as w,Nr as T,Or as E,Ot as D,Pr as O,Q as k,Qn as ee,Rr as A,Rt as j,St as te,Ur as M,Vr as N,Vt as P,W as ne,Wr as re,Xn as F,Xt as I,Y as ie,Yn as ae,Yr as L,Yt as oe,_n as se,_t as ce,an as le,ar as ue,at as de,b as R,br as fe,bt as pe,c as me,cn as he,cr as ge,ct as _e,d as et,dn as tt,dr as nt,dt as rt,en as it,er as at,et as ot,f as st,fr as ct,ft as lt,g as ut,gr as dt,h as ft,hr as pt,it as mt,jr as ht,kr as gt,lt as _t,m as en,mt as tn,n as nn,nn as z,nt as B,o as rn,on as V,or as an,ot as H,pn as on,pr as U,pt as W,q as sn,qr as cn,qt as ln,r as un,rn as dn,sn as fn,t as pn,tn as mn,tt as G,u as hn,ut as gn,v as _n,vn as er,vt as tr,wr as nr,xr as rr,xt as ir,y as ar,zr as or,zt as sr}from"./fingers-JzZF0yOK.js";function cr(){let e=null,t=!1,n=null,r=null;function i(t,a){r=e.requestAnimationFrame(i),n(t,a)}return{start:function(){t!==!0&&n!==null&&e!==null&&(r=e.requestAnimationFrame(i),t=!0)},stop:function(){e!==null&&e.cancelAnimationFrame(r),t=!1},setAnimationLoop:function(e){n=e},setContext:function(t){e=t}}}function lr(e){let t=new WeakMap;function n(t,n){let r=t.array,i=t.usage,a=r.byteLength,o=e.createBuffer(),s;if(e.bindBuffer(n,o),e.bufferData(n,r,i),t.onUploadCallback(),r instanceof Float32Array)s=e.FLOAT;else if(typeof Float16Array<`u`&&r instanceof Float16Array)s=e.HALF_FLOAT;else if(r instanceof Uint16Array)s=t.isFloat16BufferAttribute?e.HALF_FLOAT:e.UNSIGNED_SHORT;else if(r instanceof Int16Array)s=e.SHORT;else if(r instanceof Uint32Array)s=e.UNSIGNED_INT;else if(r instanceof Int32Array)s=e.INT;else if(r instanceof Int8Array)s=e.BYTE;else if(r instanceof Uint8Array)s=e.UNSIGNED_BYTE;else if(r instanceof Uint8ClampedArray)s=e.UNSIGNED_BYTE;else throw Error(`THREE.WebGLAttributes: Unsupported buffer data format: `+r);return{buffer:o,type:s,bytesPerElement:r.BYTES_PER_ELEMENT,version:t.version,size:a}}function r(t,n,r){let i=n.array,a=n.updateRanges;if(e.bindBuffer(r,t),a.length===0)e.bufferSubData(r,0,i);else{a.sort((e,t)=>e.start-t.start);let t=0;for(let e=1;e<a.length;e++){let n=a[t],r=a[e];r.start<=n.start+n.count+1?n.count=Math.max(n.count,r.start+r.count-n.start):(++t,a[t]=r)}a.length=t+1;for(let t=0,n=a.length;t<n;t++){let n=a[t];e.bufferSubData(r,n.start*i.BYTES_PER_ELEMENT,i,n.start,n.count)}n.clearUpdateRanges()}n.onUploadCallback()}return{get:function(e){return e.isInterleavedBufferAttribute&&(e=e.data),t.get(e)},remove:function(n){n.isInterleavedBufferAttribute&&(n=n.data);let r=t.get(n);r&&(e.deleteBuffer(r.buffer),t.delete(n))},update:function(e,i){if(e.isInterleavedBufferAttribute&&(e=e.data),e.isGLBufferAttribute){let n=t.get(e);(!n||n.version<e.version)&&t.set(e,{buffer:e.buffer,type:e.type,bytesPerElement:e.elementSize,version:e.version});return}let a=t.get(e);if(a===void 0)t.set(e,n(e,i));else if(a.version<e.version){if(a.size!==e.array.byteLength)throw Error(`THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.`);r(a.buffer,e,i),a.version=e.version}}}}var K={alphahash_fragment:`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,alphahash_pars_fragment:`#ifdef USE_ALPHAHASH
	const float ALPHA_HASH_SCALE = 0.05;
	float hash2D( vec2 value ) {
		return fract( 1.0e4 * sin( 17.0 * value.x + 0.1 * value.y ) * ( 0.1 + abs( sin( 13.0 * value.y + value.x ) ) ) );
	}
	float hash3D( vec3 value ) {
		return hash2D( vec2( hash2D( value.xy ), value.z ) );
	}
	float getAlphaHashThreshold( vec3 position ) {
		float maxDeriv = max(
			length( dFdx( position.xyz ) ),
			length( dFdy( position.xyz ) )
		);
		float pixScale = 1.0 / ( ALPHA_HASH_SCALE * maxDeriv );
		vec2 pixScales = vec2(
			exp2( floor( log2( pixScale ) ) ),
			exp2( ceil( log2( pixScale ) ) )
		);
		vec2 alpha = vec2(
			hash3D( floor( pixScales.x * position.xyz ) ),
			hash3D( floor( pixScales.y * position.xyz ) )
		);
		float lerpFactor = fract( log2( pixScale ) );
		float x = ( 1.0 - lerpFactor ) * alpha.x + lerpFactor * alpha.y;
		float a = min( lerpFactor, 1.0 - lerpFactor );
		vec3 cases = vec3(
			x * x / ( 2.0 * a * ( 1.0 - a ) ),
			( x - 0.5 * a ) / ( 1.0 - a ),
			1.0 - ( ( 1.0 - x ) * ( 1.0 - x ) / ( 2.0 * a * ( 1.0 - a ) ) )
		);
		float threshold = ( x < ( 1.0 - a ) )
			? ( ( x < a ) ? cases.x : cases.y )
			: cases.z;
		return clamp( threshold , 1.0e-6, 1.0 );
	}
#endif`,alphamap_fragment:`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,alphamap_pars_fragment:`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,alphatest_fragment:`#ifdef USE_ALPHATEST
	#ifdef ALPHA_TO_COVERAGE
	diffuseColor.a = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );
	if ( diffuseColor.a == 0.0 ) discard;
	#else
	if ( diffuseColor.a < alphaTest ) discard;
	#endif
#endif`,alphatest_pars_fragment:`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,aomap_fragment:`#ifdef USE_AOMAP
	float ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;
	reflectedLight.indirectDiffuse *= ambientOcclusion;
	#if defined( USE_CLEARCOAT ) 
		clearcoatSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_SHEEN ) 
		sheenSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD )
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );
	#endif
#endif`,aomap_pars_fragment:`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,batching_pars_vertex:`#ifdef USE_BATCHING
	#if ! defined( GL_ANGLE_multi_draw )
	#define gl_DrawID _gl_DrawID
	uniform int _gl_DrawID;
	#endif
	uniform highp sampler2D batchingTexture;
	uniform highp usampler2D batchingIdTexture;
	mat4 getBatchingMatrix( const in float i ) {
		int size = textureSize( batchingTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( batchingTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( batchingTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( batchingTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( batchingTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
	float getIndirectIndex( const in int i ) {
		int size = textureSize( batchingIdTexture, 0 ).x;
		int x = i % size;
		int y = i / size;
		return float( texelFetch( batchingIdTexture, ivec2( x, y ), 0 ).r );
	}
#endif
#ifdef USE_BATCHING_COLOR
	uniform sampler2D batchingColorTexture;
	vec4 getBatchingColor( const in float i ) {
		int size = textureSize( batchingColorTexture, 0 ).x;
		int j = int( i );
		int x = j % size;
		int y = j / size;
		return texelFetch( batchingColorTexture, ivec2( x, y ), 0 );
	}
#endif`,batching_vertex:`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );
#endif`,begin_vertex:`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,beginnormal_vertex:`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,bsdfs:`float G_BlinnPhong_Implicit( ) {
	return 0.25;
}
float D_BlinnPhong( const in float shininess, const in float dotNH ) {
	return RECIPROCAL_PI * ( shininess * 0.5 + 1.0 ) * pow( dotNH, shininess );
}
vec3 BRDF_BlinnPhong( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 specularColor, const in float shininess ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( specularColor, 1.0, dotVH );
	float G = G_BlinnPhong_Implicit( );
	float D = D_BlinnPhong( shininess, dotNH );
	return F * ( G * D );
} // validated`,iridescence_fragment:`#ifdef USE_IRIDESCENCE
	const mat3 XYZ_TO_REC709 = mat3(
		 3.2404542, -0.9692660,  0.0556434,
		-1.5371385,  1.8760108, -0.2040259,
		-0.4985314,  0.0415560,  1.0572252
	);
	vec3 Fresnel0ToIor( vec3 fresnel0 ) {
		vec3 sqrtF0 = sqrt( fresnel0 );
		return ( vec3( 1.0 ) + sqrtF0 ) / ( vec3( 1.0 ) - sqrtF0 );
	}
	vec3 IorToFresnel0( vec3 transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - vec3( incidentIor ) ) / ( transmittedIor + vec3( incidentIor ) ) );
	}
	float IorToFresnel0( float transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - incidentIor ) / ( transmittedIor + incidentIor ));
	}
	vec3 evalSensitivity( float OPD, vec3 shift ) {
		float phase = 2.0 * PI * OPD * 1.0e-9;
		vec3 val = vec3( 5.4856e-13, 4.4201e-13, 5.2481e-13 );
		vec3 pos = vec3( 1.6810e+06, 1.7953e+06, 2.2084e+06 );
		vec3 var = vec3( 4.3278e+09, 9.3046e+09, 6.6121e+09 );
		vec3 xyz = val * sqrt( 2.0 * PI * var ) * cos( pos * phase + shift ) * exp( - pow2( phase ) * var );
		xyz.x += 9.7470e-14 * sqrt( 2.0 * PI * 4.5282e+09 ) * cos( 2.2399e+06 * phase + shift[ 0 ] ) * exp( - 4.5282e+09 * pow2( phase ) );
		xyz /= 1.0685e-7;
		vec3 rgb = XYZ_TO_REC709 * xyz;
		return rgb;
	}
	vec3 evalIridescence( float outsideIOR, float eta2, float cosTheta1, float thinFilmThickness, vec3 baseF0 ) {
		vec3 I;
		float iridescenceIOR = mix( outsideIOR, eta2, smoothstep( 0.0, 0.03, thinFilmThickness ) );
		float sinTheta2Sq = pow2( outsideIOR / iridescenceIOR ) * ( 1.0 - pow2( cosTheta1 ) );
		float cosTheta2Sq = 1.0 - sinTheta2Sq;
		if ( cosTheta2Sq < 0.0 ) {
			return vec3( 1.0 );
		}
		float cosTheta2 = sqrt( cosTheta2Sq );
		float R0 = IorToFresnel0( iridescenceIOR, outsideIOR );
		float R12 = F_Schlick( R0, 1.0, cosTheta1 );
		float T121 = 1.0 - R12;
		float phi12 = 0.0;
		if ( iridescenceIOR < outsideIOR ) phi12 = PI;
		float phi21 = PI - phi12;
		vec3 baseIOR = Fresnel0ToIor( clamp( baseF0, 0.0, 0.9999 ) );		vec3 R1 = IorToFresnel0( baseIOR, iridescenceIOR );
		vec3 R23 = F_Schlick( R1, 1.0, cosTheta2 );
		vec3 phi23 = vec3( 0.0 );
		if ( baseIOR[ 0 ] < iridescenceIOR ) phi23[ 0 ] = PI;
		if ( baseIOR[ 1 ] < iridescenceIOR ) phi23[ 1 ] = PI;
		if ( baseIOR[ 2 ] < iridescenceIOR ) phi23[ 2 ] = PI;
		float OPD = 2.0 * iridescenceIOR * thinFilmThickness * cosTheta2;
		vec3 phi = vec3( phi21 ) + phi23;
		vec3 R123 = clamp( R12 * R23, 1e-5, 0.9999 );
		vec3 r123 = sqrt( R123 );
		vec3 Rs = pow2( T121 ) * R23 / ( vec3( 1.0 ) - R123 );
		vec3 C0 = R12 + Rs;
		I = C0;
		vec3 Cm = Rs - T121;
		for ( int m = 1; m <= 2; ++ m ) {
			Cm *= r123;
			vec3 Sm = 2.0 * evalSensitivity( float( m ) * OPD, float( m ) * phi );
			I += Cm * Sm;
		}
		return max( I, vec3( 0.0 ) );
	}
#endif`,bumpmap_pars_fragment:`#ifdef USE_BUMPMAP
	uniform sampler2D bumpMap;
	uniform float bumpScale;
	vec2 dHdxy_fwd() {
		vec2 dSTdx = dFdx( vBumpMapUv );
		vec2 dSTdy = dFdy( vBumpMapUv );
		float Hll = bumpScale * texture2D( bumpMap, vBumpMapUv ).x;
		float dBx = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdx ).x - Hll;
		float dBy = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdy ).x - Hll;
		return vec2( dBx, dBy );
	}
	vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {
		vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );
		vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );
		vec3 vN = surf_norm;
		vec3 R1 = cross( vSigmaY, vN );
		vec3 R2 = cross( vN, vSigmaX );
		float fDet = dot( vSigmaX, R1 ) * faceDirection;
		vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
		return normalize( abs( fDet ) * surf_norm - vGrad );
	}
#endif`,clipping_planes_fragment:`#if NUM_CLIPPING_PLANES > 0
	vec4 plane;
	#ifdef ALPHA_TO_COVERAGE
		float distanceToPlane, distanceGradient;
		float clipOpacity = 1.0;
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
			distanceGradient = fwidth( distanceToPlane ) / 2.0;
			clipOpacity *= smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			if ( clipOpacity == 0.0 ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			float unionClipOpacity = 1.0;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
				distanceGradient = fwidth( distanceToPlane ) / 2.0;
				unionClipOpacity *= 1.0 - smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			}
			#pragma unroll_loop_end
			clipOpacity *= 1.0 - unionClipOpacity;
		#endif
		diffuseColor.a *= clipOpacity;
		if ( diffuseColor.a == 0.0 ) discard;
	#else
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			if ( dot( vClipPosition, plane.xyz ) > plane.w ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			bool clipped = true;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				clipped = ( dot( vClipPosition, plane.xyz ) > plane.w ) && clipped;
			}
			#pragma unroll_loop_end
			if ( clipped ) discard;
		#endif
	#endif
#endif`,clipping_planes_pars_fragment:`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,clipping_planes_pars_vertex:`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,clipping_planes_vertex:`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,color_fragment:`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#endif`,color_pars_fragment:`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#endif`,color_pars_vertex:`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	varying vec4 vColor;
#endif`,color_vertex:`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	vColor = vec4( 1.0 );
#endif
#ifdef USE_COLOR_ALPHA
	vColor *= color;
#elif defined( USE_COLOR )
	vColor.rgb *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.rgb *= instanceColor.rgb;
#endif
#ifdef USE_BATCHING_COLOR
	vColor *= getBatchingColor( getIndirectIndex( gl_DrawID ) );
#endif`,common:`#define PI 3.141592653589793
#define PI2 6.283185307179586
#define PI_HALF 1.5707963267948966
#define RECIPROCAL_PI 0.3183098861837907
#define RECIPROCAL_PI2 0.15915494309189535
#define EPSILON 1e-6
#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
#define whiteComplement( a ) ( 1.0 - saturate( a ) )
float pow2( const in float x ) { return x*x; }
vec3 pow2( const in vec3 x ) { return x*x; }
float pow3( const in float x ) { return x*x*x; }
float pow4( const in float x ) { float x2 = x*x; return x2*x2; }
float max3( const in vec3 v ) { return max( max( v.x, v.y ), v.z ); }
float average( const in vec3 v ) { return dot( v, vec3( 0.3333333 ) ); }
highp float rand( const in vec2 uv ) {
	const highp float a = 12.9898, b = 78.233, c = 43758.5453;
	highp float dt = dot( uv.xy, vec2( a,b ) ), sn = mod( dt, PI );
	return fract( sin( sn ) * c );
}
#ifdef HIGH_PRECISION
	float precisionSafeLength( vec3 v ) { return length( v ); }
#else
	float precisionSafeLength( vec3 v ) {
		float maxComponent = max3( abs( v ) );
		return length( v / maxComponent ) * maxComponent;
	}
#endif
struct IncidentLight {
	vec3 color;
	vec3 direction;
	bool visible;
};
struct ReflectedLight {
	vec3 directDiffuse;
	vec3 directSpecular;
	vec3 indirectDiffuse;
	vec3 indirectSpecular;
};
#ifdef USE_ALPHAHASH
	varying vec3 vPosition;
#endif
vec3 transformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );
}
#define inverseTransformDirection transformDirectionByInverseViewMatrix
vec3 transformNormalByInverseViewMatrix( in vec3 normal, in mat4 viewMatrix ) {
	return normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz );
}
vec3 transformDirectionByInverseViewMatrix( in vec3 dir, in mat4 viewMatrix ) {
	return normalize( ( vec4( dir, 0.0 ) * viewMatrix ).xyz );
}
bool isPerspectiveMatrix( mat4 m ) {
	return m[ 2 ][ 3 ] == - 1.0;
}
vec2 equirectUv( in vec3 dir ) {
	float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;
	float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;
	return vec2( u, v );
}
vec3 BRDF_Lambert( const in vec3 diffuseColor ) {
	return RECIPROCAL_PI * diffuseColor;
}
vec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
}
float F_Schlick( const in float f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
} // validated`,defaultnormal_vertex:`vec3 transformedNormal = objectNormal;
#ifdef USE_TANGENT
	vec3 transformedTangent = objectTangent;
#endif
#ifdef USE_BATCHING
	mat3 bm = mat3( batchingMatrix );
	transformedNormal /= vec3( dot( bm[ 0 ], bm[ 0 ] ), dot( bm[ 1 ], bm[ 1 ] ), dot( bm[ 2 ], bm[ 2 ] ) );
	transformedNormal = bm * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = bm * transformedTangent;
	#endif
#endif
#ifdef USE_INSTANCING
	mat3 im = mat3( instanceMatrix );
	transformedNormal /= vec3( dot( im[ 0 ], im[ 0 ] ), dot( im[ 1 ], im[ 1 ] ), dot( im[ 2 ], im[ 2 ] ) );
	transformedNormal = im * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = im * transformedTangent;
	#endif
#endif
transformedNormal = normalMatrix * transformedNormal;
#ifdef FLIP_SIDED
	transformedNormal = - transformedNormal;
#endif
#ifdef USE_TANGENT
	transformedTangent = ( modelViewMatrix * vec4( transformedTangent, 0.0 ) ).xyz;
#endif`,displacementmap_pars_vertex:`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,displacementmap_vertex:`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,emissivemap_fragment:`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	#ifdef DECODE_VIDEO_TEXTURE_EMISSIVE
		emissiveColor = sRGBTransferEOTF( emissiveColor );
	#endif
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,emissivemap_pars_fragment:`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,colorspace_fragment:`gl_FragColor = linearToOutputTexel( gl_FragColor );`,colorspace_pars_fragment:`vec4 LinearTransferOETF( in vec4 value ) {
	return value;
}
vec4 sRGBTransferEOTF( in vec4 value ) {
	return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );
}
vec4 sRGBTransferOETF( in vec4 value ) {
	return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}`,envmap_fragment:`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vec3 cameraToFrag;
		if ( isOrthographic ) {
			cameraToFrag = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToFrag = normalize( vWorldPosition - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vec3 reflectVec = reflect( cameraToFrag, worldNormal );
		#else
			vec3 reflectVec = refract( cameraToFrag, worldNormal, refractionRatio );
		#endif
	#else
		vec3 reflectVec = vReflect;
	#endif
	#ifdef ENVMAP_TYPE_CUBE
		vec4 envColor = textureCube( envMap, envMapRotation * reflectVec );
		#ifdef ENVMAP_BLENDING_MULTIPLY
			outgoingLight = mix( outgoingLight, outgoingLight * envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_MIX )
			outgoingLight = mix( outgoingLight, envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_ADD )
			outgoingLight += envColor.xyz * specularStrength * reflectivity;
		#endif
	#endif
#endif`,envmap_common_pars_fragment:`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform mat3 envMapRotation;
	uniform samplerCube envMap;
	#ifdef ENVMAP_TYPE_PMREM
		float roughnessToMip( const in float roughness ) {
			float r = clamp( roughness, 0.0, 1.0 );
			return ENVMAP_MAX_LOD * r * ( 2.0 - r );
		}
	#endif
#endif`,envmap_pars_fragment:`#ifdef USE_ENVMAP
	uniform float reflectivity;
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		varying vec3 vWorldPosition;
		uniform float refractionRatio;
	#else
		varying vec3 vReflect;
	#endif
#endif`,envmap_pars_vertex:`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,envmap_physical_pars_fragment:`#ifdef USE_ENVMAP
	vec3 getIBLIrradiance( const in vec3 normal ) {
		#ifdef ENVMAP_TYPE_PMREM
			vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
			vec4 envMapColor = textureLod( envMap, envMapRotation * worldNormal, ENVMAP_MAX_LOD );
			return PI * envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
		#ifdef ENVMAP_TYPE_PMREM
			vec3 reflectVec = reflect( - viewDir, normal );
			reflectVec = normalize( mix( reflectVec, normal, pow4( roughness ) ) );
			reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
			vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );
			return envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	#ifdef USE_RETROREFLECTION
		vec3 getIBLRetroRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
			#ifdef ENVMAP_TYPE_PMREM
				vec3 retroVec = normalize( mix( viewDir, normal, pow4( roughness ) ) );
				retroVec = transformDirectionByInverseViewMatrix( retroVec, viewMatrix );
				vec4 envMapColor = textureLod( envMap, envMapRotation * retroVec, roughnessToMip( roughness ) );
				return envMapColor.rgb * envMapIntensity;
			#else
				return vec3( 0.0 );
			#endif
		}
	#endif
	#ifdef USE_ANISOTROPY
		vec3 getIBLAnisotropyRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
			#ifdef ENVMAP_TYPE_PMREM
				vec3 bentNormal = cross( bitangent, viewDir );
				bentNormal = normalize( cross( bentNormal, bitangent ) );
				bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
				return getIBLRadiance( viewDir, bentNormal, roughness );
			#else
				return vec3( 0.0 );
			#endif
		}
		#ifdef USE_RETROREFLECTION
			vec3 getIBLAnisotropyRetroRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
				#ifdef ENVMAP_TYPE_PMREM
					vec3 bentNormal = cross( bitangent, viewDir );
					bentNormal = normalize( cross( bentNormal, bitangent ) );
					bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
					return getIBLRetroRadiance( viewDir, bentNormal, roughness );
				#else
					return vec3( 0.0 );
				#endif
			}
		#endif
	#endif
#endif`,envmap_vertex:`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vWorldPosition = worldPosition.xyz;
	#else
		vec3 cameraToVertex;
		if ( isOrthographic ) {
			cameraToVertex = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToVertex = normalize( worldPosition.xyz - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vReflect = reflect( cameraToVertex, worldNormal );
		#else
			vReflect = refract( cameraToVertex, worldNormal, refractionRatio );
		#endif
	#endif
#endif`,fog_vertex:`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,fog_pars_vertex:`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,fog_fragment:`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,fog_pars_fragment:`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,gradientmap_pars_fragment:`#ifdef USE_GRADIENTMAP
	uniform sampler2D gradientMap;
#endif
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
	float dotNL = dot( normal, lightDirection );
	vec2 coord = vec2( dotNL * 0.5 + 0.5, 0.0 );
	#ifdef USE_GRADIENTMAP
		return vec3( texture2D( gradientMap, coord ).r );
	#else
		vec2 fw = fwidth( coord ) * 0.5;
		return mix( vec3( 0.7 ), vec3( 1.0 ), smoothstep( 0.7 - fw.x, 0.7 + fw.x, coord.x ) );
	#endif
}`,lightmap_pars_fragment:`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,lights_lambert_fragment:`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,lights_lambert_pars_fragment:`varying vec3 vViewPosition;
struct LambertMaterial {
	vec3 diffuseColor;
	float specularStrength;
};
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Lambert
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,lights_pars_begin:`uniform bool receiveShadow;
uniform vec3 ambientLightColor;
#if defined( USE_LIGHT_PROBES )
	uniform vec3 lightProbe[ 9 ];
#endif
vec3 shGetIrradianceAt( in vec3 normal, in vec3 shCoefficients[ 9 ] ) {
	float x = normal.x, y = normal.y, z = normal.z;
	vec3 result = shCoefficients[ 0 ] * 0.886227;
	result += shCoefficients[ 1 ] * 2.0 * 0.511664 * y;
	result += shCoefficients[ 2 ] * 2.0 * 0.511664 * z;
	result += shCoefficients[ 3 ] * 2.0 * 0.511664 * x;
	result += shCoefficients[ 4 ] * 2.0 * 0.429043 * x * y;
	result += shCoefficients[ 5 ] * 2.0 * 0.429043 * y * z;
	result += shCoefficients[ 6 ] * ( 0.743125 * z * z - 0.247708 );
	result += shCoefficients[ 7 ] * 2.0 * 0.429043 * x * z;
	result += shCoefficients[ 8 ] * 0.429043 * ( x * x - y * y );
	return result;
}
vec3 getLightProbeIrradiance( const in vec3 lightProbe[ 9 ], const in vec3 normal ) {
	vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
	vec3 irradiance = shGetIrradianceAt( worldNormal, lightProbe );
	return irradiance;
}
vec3 getAmbientLightIrradiance( const in vec3 ambientLightColor ) {
	vec3 irradiance = ambientLightColor;
	return irradiance;
}
float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );
	if ( cutoffDistance > 0.0 ) {
		distanceFalloff *= pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) );
	}
	return distanceFalloff;
}
float getSpotAttenuation( const in float coneCosine, const in float penumbraCosine, const in float angleCosine ) {
	return smoothstep( coneCosine, penumbraCosine, angleCosine );
}
#if NUM_SUN_LIGHTS > 0
	struct SunLight {
		vec3 direction;
		vec3 color;
	};
	uniform SunLight sunLights[ NUM_SUN_LIGHTS ];
	void getSunLightInfo( const in SunLight sunLight, out IncidentLight light ) {
		light.color = sunLight.color;
		light.direction = sunLight.direction;
		light.visible = true;
	}
#endif
#if NUM_DIR_LIGHTS > 0
	struct DirectionalLight {
		vec3 direction;
		vec3 color;
	};
	uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
	void getDirectionalLightInfo( const in DirectionalLight directionalLight, out IncidentLight light ) {
		light.color = directionalLight.color;
		light.direction = directionalLight.direction;
		light.visible = true;
	}
#endif
#if NUM_POINT_LIGHTS > 0
	struct PointLight {
		vec3 position;
		vec3 color;
		float distance;
		float decay;
	};
	uniform PointLight pointLights[ NUM_POINT_LIGHTS ];
	void getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = pointLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float lightDistance = length( lVector );
		light.color = pointLight.color;
		light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );
		light.visible = ( light.color != vec3( 0.0 ) );
	}
#endif
#if NUM_SPOT_LIGHTS > 0
	struct SpotLight {
		vec3 position;
		vec3 direction;
		vec3 color;
		float distance;
		float decay;
		float coneCos;
		float penumbraCos;
	};
	uniform SpotLight spotLights[ NUM_SPOT_LIGHTS ];
	void getSpotLightInfo( const in SpotLight spotLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = spotLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float angleCos = dot( light.direction, spotLight.direction );
		float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );
		if ( spotAttenuation > 0.0 ) {
			float lightDistance = length( lVector );
			light.color = spotLight.color * spotAttenuation;
			light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );
			light.visible = ( light.color != vec3( 0.0 ) );
		} else {
			light.color = vec3( 0.0 );
			light.visible = false;
		}
	}
#endif
#if NUM_RECT_AREA_LIGHTS > 0
	struct RectAreaLight {
		vec3 color;
		vec3 position;
		vec3 halfWidth;
		vec3 halfHeight;
	};
	uniform sampler2D ltc_1;	uniform sampler2D ltc_2;
	uniform RectAreaLight rectAreaLights[ NUM_RECT_AREA_LIGHTS ];
#endif
#if NUM_HEMI_LIGHTS > 0
	struct HemisphereLight {
		vec3 direction;
		vec3 skyColor;
		vec3 groundColor;
	};
	uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];
	vec3 getHemisphereLightIrradiance( const in HemisphereLight hemiLight, const in vec3 normal ) {
		float dotNL = dot( normal, hemiLight.direction );
		float hemiDiffuseWeight = 0.5 * dotNL + 0.5;
		vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );
		return irradiance;
	}
#endif
#include <lightprobes_pars_fragment>`,lights_toon_fragment:`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,lights_toon_pars_fragment:`varying vec3 vViewPosition;
struct ToonMaterial {
	vec3 diffuseColor;
};
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Toon
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,lights_phong_fragment:`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,lights_phong_pars_fragment:`varying vec3 vViewPosition;
struct BlinnPhongMaterial {
	vec3 diffuseColor;
	vec3 specularColor;
	float specularShininess;
	float specularStrength;
};
void RE_Direct_BlinnPhong( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong( directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularShininess ) * material.specularStrength;
}
void RE_IndirectDiffuse_BlinnPhong( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_BlinnPhong
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,lights_physical_fragment:`PhysicalMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.diffuseContribution = diffuseColor.rgb * ( 1.0 - metalnessFactor );
material.metalness = metalnessFactor;
vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
float geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );
material.roughness = max( roughnessFactor, 0.045 );
material.roughness += geometryRoughness;
material.roughness = min( material.roughness, 1.0 );
#ifdef USE_DIFFUSE_ROUGHNESS
	float diffuseRoughnessFactor = diffuseRoughness;
	#ifdef USE_DIFFUSE_ROUGHNESSMAP
		diffuseRoughnessFactor *= texture2D( diffuseRoughnessMap, vDiffuseRoughnessMapUv ).r;
	#endif
	material.diffuseRoughness = saturate( diffuseRoughnessFactor );
#endif
#ifdef IOR
	material.ior = ior;
	#ifdef USE_SPECULAR
		float specularIntensityFactor = specularIntensity;
		vec3 specularColorFactor = specularColor;
		#ifdef USE_SPECULAR_COLORMAP
			specularColorFactor *= texture2D( specularColorMap, vSpecularColorMapUv ).rgb;
		#endif
		#ifdef USE_SPECULAR_INTENSITYMAP
			specularIntensityFactor *= texture2D( specularIntensityMap, vSpecularIntensityMapUv ).a;
		#endif
		material.specularF90 = mix( specularIntensityFactor, 1.0, metalnessFactor );
	#else
		float specularIntensityFactor = 1.0;
		vec3 specularColorFactor = vec3( 1.0 );
		material.specularF90 = 1.0;
	#endif
	material.specularColor = min( pow2( ( material.ior - 1.0 ) / ( material.ior + 1.0 ) ) * specularColorFactor, vec3( 1.0 ) ) * specularIntensityFactor;
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
#else
	material.specularColor = vec3( 0.04 );
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
	material.specularF90 = 1.0;
#endif
#ifdef USE_CLEARCOAT
	material.clearcoat = clearcoat;
	material.clearcoatRoughness = clearcoatRoughness;
	material.clearcoatF0 = vec3( 0.04 );
	material.clearcoatF90 = 1.0;
	#ifdef USE_CLEARCOATMAP
		material.clearcoat *= texture2D( clearcoatMap, vClearcoatMapUv ).x;
	#endif
	#ifdef USE_CLEARCOAT_ROUGHNESSMAP
		material.clearcoatRoughness *= texture2D( clearcoatRoughnessMap, vClearcoatRoughnessMapUv ).y;
	#endif
	material.clearcoat = saturate( material.clearcoat );	material.clearcoatRoughness = max( material.clearcoatRoughness, 0.045 );
	material.clearcoatRoughness += geometryRoughness;
	material.clearcoatRoughness = min( material.clearcoatRoughness, 1.0 );
#endif
#ifdef USE_DISPERSION
	material.dispersion = dispersion;
#endif
#ifdef USE_RETROREFLECTION
	material.retroreflectivity = retroreflectivity;
#endif
#ifdef USE_IRIDESCENCE
	material.iridescence = iridescence;
	material.iridescenceIOR = iridescenceIOR;
	#ifdef USE_IRIDESCENCEMAP
		material.iridescence *= texture2D( iridescenceMap, vIridescenceMapUv ).r;
	#endif
	#ifdef USE_IRIDESCENCE_THICKNESSMAP
		material.iridescenceThickness = (iridescenceThicknessMaximum - iridescenceThicknessMinimum) * texture2D( iridescenceThicknessMap, vIridescenceThicknessMapUv ).g + iridescenceThicknessMinimum;
	#else
		material.iridescenceThickness = iridescenceThicknessMaximum;
	#endif
#endif
#ifdef USE_SHEEN
	material.sheenColor = sheenColor;
	#ifdef USE_SHEEN_COLORMAP
		material.sheenColor *= texture2D( sheenColorMap, vSheenColorMapUv ).rgb;
	#endif
	material.sheenRoughness = clamp( sheenRoughness, 0.0001, 1.0 );
	#ifdef USE_SHEEN_ROUGHNESSMAP
		material.sheenRoughness *= texture2D( sheenRoughnessMap, vSheenRoughnessMapUv ).a;
	#endif
#endif
#ifdef USE_ANISOTROPY
	#ifdef USE_ANISOTROPYMAP
		mat2 anisotropyMat = mat2( anisotropyVector.x, anisotropyVector.y, - anisotropyVector.y, anisotropyVector.x );
		vec3 anisotropyPolar = texture2D( anisotropyMap, vAnisotropyMapUv ).rgb;
		vec2 anisotropyV = anisotropyMat * normalize( 2.0 * anisotropyPolar.rg - vec2( 1.0 ) ) * anisotropyPolar.b;
	#else
		vec2 anisotropyV = anisotropyVector;
	#endif
	material.anisotropy = length( anisotropyV );
	if( material.anisotropy == 0.0 ) {
		anisotropyV = vec2( 1.0, 0.0 );
	} else {
		anisotropyV /= material.anisotropy;
		material.anisotropy = saturate( material.anisotropy );
	}
	material.alphaT = mix( pow2( material.roughness ), 1.0, pow2( material.anisotropy ) );
	material.anisotropyT = tbn[ 0 ] * anisotropyV.x + tbn[ 1 ] * anisotropyV.y;
	material.anisotropyB = tbn[ 1 ] * anisotropyV.x - tbn[ 0 ] * anisotropyV.y;
#endif`,lights_physical_pars_fragment:`uniform sampler2D dfgLUT;
struct PhysicalMaterial {
	vec3 diffuseColor;
	vec3 diffuseContribution;
	vec3 specularColor;
	vec3 specularColorBlended;
	float roughness;
	float metalness;
	float specularF90;
	float dispersion;
	vec2 dfg;
	vec3 multiScatteringCompensation;
	#ifdef USE_DIFFUSE_ROUGHNESS
		float diffuseRoughness;
	#endif
	#ifdef USE_RETROREFLECTION
		float retroreflectivity;
	#endif
	#ifdef USE_CLEARCOAT
		float clearcoat;
		float clearcoatRoughness;
		vec3 clearcoatF0;
		float clearcoatF90;
	#endif
	#ifdef USE_IRIDESCENCE
		float iridescence;
		float iridescenceIOR;
		float iridescenceThickness;
		vec3 iridescenceFresnel;
		vec3 iridescenceF0Dielectric;
		vec3 iridescenceF0Metallic;
	#endif
	#ifdef USE_SHEEN
		vec3 sheenColor;
		float sheenRoughness;
	#endif
	#ifdef IOR
		float ior;
	#endif
	#ifdef USE_TRANSMISSION
		float transmission;
		float transmissionAlpha;
		float thickness;
		float attenuationDistance;
		vec3 attenuationColor;
	#endif
	#ifdef USE_ANISOTROPY
		float anisotropy;
		float alphaT;
		vec3 anisotropyT;
		vec3 anisotropyB;
	#endif
};
vec3 clearcoatSpecularDirect = vec3( 0.0 );
vec3 clearcoatSpecularIndirect = vec3( 0.0 );
vec3 sheenSpecularDirect = vec3( 0.0 );
vec3 sheenSpecularIndirect = vec3(0.0 );
vec3 Schlick_to_F0( const in vec3 f, const in float f90, const in float dotVH ) {
    float x = clamp( 1.0 - dotVH, 0.0, 1.0 );
    float x2 = x * x;
    float x5 = clamp( x * x2 * x2, 0.0, 0.9999 );
    return ( f - vec3( f90 ) * x5 ) / ( 1.0 - x5 );
}
#ifdef USE_DIFFUSE_ROUGHNESS
	const float EON_EPSILON = 1e-7;
	float FON_DirectionalAlbedo( const in float mu, const in float roughness, const in float A ) {
		float muComp = 1.0 - mu;
		float gOverPi = muComp * ( 0.0571085289 + muComp * ( 0.491881867 + muComp * ( - 0.332181442 + muComp * 0.0714429953 ) ) );
		return A * ( 1.0 + roughness * gOverPi );
	}
	vec3 BRDF_EON( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 diffuseColor, const in float roughness ) {
		vec3 rho = saturate( diffuseColor );
		if ( roughness <= EON_EPSILON ) return BRDF_Lambert( rho );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float s = dot( lightDir, viewDir ) - dotNL * dotNV;
		float sOverT = ( s > 0.0 ) ? s / max( max( dotNL, dotNV ), EON_EPSILON ) : s;
		float A = 1.0 / ( 1.0 + ( 0.5 - 2.0 / ( 3.0 * PI ) ) * roughness );
		vec3 singleScatter = rho * RECIPROCAL_PI * A * ( 1.0 + roughness * sOverT );
		float averageAlbedo = A * ( 1.0 + ( 2.0 / 3.0 - 28.0 / ( 15.0 * PI ) ) * roughness );
		float albedoV = FON_DirectionalAlbedo( dotNV, roughness, A );
		float albedoL = FON_DirectionalAlbedo( dotNL, roughness, A );
		vec3 rhoMultiScatter = rho * rho * averageAlbedo / max( vec3( EON_EPSILON ), vec3( 1.0 ) - rho * ( 1.0 - averageAlbedo ) );
		vec3 multiScatter = rhoMultiScatter * RECIPROCAL_PI
			* max( EON_EPSILON, 1.0 - albedoV )
			* max( EON_EPSILON, 1.0 - albedoL )
			/ max( EON_EPSILON, 1.0 - averageAlbedo );
		return singleScatter + multiScatter;
	}
	vec3 EON_DirectionalAlbedo( const in vec3 diffuseColor, const in float roughness, const in float dotNV ) {
		vec3 rho = saturate( diffuseColor );
		if ( roughness <= EON_EPSILON ) return rho;
		float A = 1.0 / ( 1.0 + ( 0.5 - 2.0 / ( 3.0 * PI ) ) * roughness );
		float directionalAlbedo = FON_DirectionalAlbedo( dotNV, roughness, A );
		float averageAlbedo = A * ( 1.0 + ( 2.0 / 3.0 - 28.0 / ( 15.0 * PI ) ) * roughness );
		vec3 rhoMultiScatter = rho * rho * averageAlbedo / max( vec3( EON_EPSILON ), vec3( 1.0 ) - rho * ( 1.0 - averageAlbedo ) );
		return rho * directionalAlbedo + rhoMultiScatter * ( 1.0 - directionalAlbedo );
	}
#endif
float V_GGX_SmithCorrelated( const in float alpha, const in float dotNL, const in float dotNV ) {
	float a2 = pow2( alpha );
	float gv = dotNL * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNV ) );
	float gl = dotNV * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNL ) );
	return 0.5 / max( gv + gl, EPSILON );
}
float D_GGX( const in float alpha, const in float dotNH ) {
	float a2 = pow2( alpha );
	float denom = pow2( dotNH ) * ( a2 - 1.0 ) + 1.0;
	return RECIPROCAL_PI * a2 / pow2( denom );
}
#ifdef USE_ANISOTROPY
	float V_GGX_SmithCorrelated_Anisotropic( const in float alphaT, const in float alphaB, const in float dotTV, const in float dotBV, const in float dotTL, const in float dotBL, const in float dotNV, const in float dotNL ) {
		float gv = dotNL * length( vec3( alphaT * dotTV, alphaB * dotBV, dotNV ) );
		float gl = dotNV * length( vec3( alphaT * dotTL, alphaB * dotBL, dotNL ) );
		return 0.5 / max( gv + gl, EPSILON );
	}
	float D_GGX_Anisotropic( const in float alphaT, const in float alphaB, const in float dotNH, const in float dotTH, const in float dotBH ) {
		float a2 = alphaT * alphaB;
		highp vec3 v = vec3( alphaB * dotTH, alphaT * dotBH, a2 * dotNH );
		highp float v2 = dot( v, v );
		float w2 = a2 / v2;
		return RECIPROCAL_PI * a2 * pow2 ( w2 );
	}
#endif
#ifdef USE_CLEARCOAT
	vec3 BRDF_GGX_Clearcoat( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material) {
		vec3 f0 = material.clearcoatF0;
		float f90 = material.clearcoatF90;
		float roughness = max( material.clearcoatRoughness, 0.045 );
		float alpha = pow2( roughness );
		vec3 halfDir = normalize( lightDir + viewDir );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float dotNH = saturate( dot( normal, halfDir ) );
		float dotVH = saturate( dot( viewDir, halfDir ) );
		vec3 F = F_Schlick( f0, f90, dotVH );
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
		return F * ( V * D );
	}
#endif
vec3 BRDF_GGX( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material ) {
	vec3 f0 = material.specularColorBlended;
	float f90 = material.specularF90;
	float roughness = max( material.roughness, 0.045 );
	float alpha = pow2( roughness );
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( f0, f90, dotVH );
	#ifdef USE_IRIDESCENCE
		F = mix( F, material.iridescenceFresnel, material.iridescence );
	#endif
	#ifdef USE_ANISOTROPY
		float dotTL = dot( material.anisotropyT, lightDir );
		float dotTV = dot( material.anisotropyT, viewDir );
		float dotTH = dot( material.anisotropyT, halfDir );
		float dotBL = dot( material.anisotropyB, lightDir );
		float dotBV = dot( material.anisotropyB, viewDir );
		float dotBH = dot( material.anisotropyB, halfDir );
		float alphaT = max( material.alphaT, alpha );
		float V = V_GGX_SmithCorrelated_Anisotropic( alphaT, alpha, dotTV, dotBV, dotTL, dotBL, dotNV, dotNL );
		float D = D_GGX_Anisotropic( alphaT, alpha, dotNH, dotTH, dotBH );
	#else
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
	#endif
	return F * ( V * D );
}
vec2 LTC_Uv( const in vec3 N, const in vec3 V, const in float roughness ) {
	const float LUT_SIZE = 64.0;
	const float LUT_SCALE = ( LUT_SIZE - 1.0 ) / LUT_SIZE;
	const float LUT_BIAS = 0.5 / LUT_SIZE;
	float dotNV = saturate( dot( N, V ) );
	vec2 uv = vec2( roughness, sqrt( 1.0 - dotNV ) );
	uv = uv * LUT_SCALE + LUT_BIAS;
	return uv;
}
float LTC_ClippedSphereFormFactor( const in vec3 f ) {
	float l = length( f );
	return max( ( l * l + f.z ) / ( l + 1.0 ), 0.0 );
}
vec3 LTC_EdgeVectorFormFactor( const in vec3 v1, const in vec3 v2 ) {
	float x = dot( v1, v2 );
	float y = abs( x );
	float a = 0.8543985 + ( 0.4965155 + 0.0145206 * y ) * y;
	float b = 3.4175940 + ( 4.1616724 + y ) * y;
	float v = a / b;
	float theta_sintheta = ( x > 0.0 ) ? v : 0.5 * inversesqrt( max( 1.0 - x * x, 1e-7 ) ) - v;
	return cross( v1, v2 ) * theta_sintheta;
}
vec3 LTC_Evaluate( const in vec3 N, const in vec3 V, const in vec3 P, const in mat3 mInv, const in vec3 rectCoords[ 4 ] ) {
	vec3 v1 = rectCoords[ 1 ] - rectCoords[ 0 ];
	vec3 v2 = rectCoords[ 3 ] - rectCoords[ 0 ];
	vec3 lightNormal = cross( v1, v2 );
	if( dot( lightNormal, P - rectCoords[ 0 ] ) < 0.0 ) return vec3( 0.0 );
	vec3 T1, T2;
	T1 = normalize( V - N * dot( V, N ) );
	T2 = - cross( N, T1 );
	mat3 mat = mInv * transpose( mat3( T1, T2, N ) );
	vec3 coords[ 4 ];
	coords[ 0 ] = mat * ( rectCoords[ 0 ] - P );
	coords[ 1 ] = mat * ( rectCoords[ 1 ] - P );
	coords[ 2 ] = mat * ( rectCoords[ 2 ] - P );
	coords[ 3 ] = mat * ( rectCoords[ 3 ] - P );
	coords[ 0 ] = normalize( coords[ 0 ] );
	coords[ 1 ] = normalize( coords[ 1 ] );
	coords[ 2 ] = normalize( coords[ 2 ] );
	coords[ 3 ] = normalize( coords[ 3 ] );
	vec3 vectorFormFactor = vec3( 0.0 );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 0 ], coords[ 1 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 1 ], coords[ 2 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 2 ], coords[ 3 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 3 ], coords[ 0 ] );
	float result = LTC_ClippedSphereFormFactor( vectorFormFactor );
	return vec3( result );
}
#if defined( USE_SHEEN )
float D_Charlie( float roughness, float dotNH ) {
	float alpha = pow2( roughness );
	float invAlpha = 1.0 / alpha;
	float cos2h = dotNH * dotNH;
	float sin2h = max( 1.0 - cos2h, 0.0078125 );
	return ( 2.0 + invAlpha ) * pow( sin2h, invAlpha * 0.5 ) / ( 2.0 * PI );
}
float V_Neubelt( float dotNV, float dotNL ) {
	return saturate( 1.0 / ( 4.0 * ( dotNL + dotNV - dotNL * dotNV ) ) );
}
vec3 BRDF_Sheen( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, vec3 sheenColor, const in float sheenRoughness ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float D = D_Charlie( sheenRoughness, dotNH );
	float V = V_Neubelt( dotNV, dotNL );
	return sheenColor * ( D * V );
}
#endif
float IBLSheenBRDF( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	float r2 = roughness * roughness;
	float rInv = 1.0 / ( roughness + 0.1 );
	float a = -1.9362 + 1.0678 * roughness + 0.4573 * r2 - 0.8469 * rInv;
	float b = -0.6014 + 0.5538 * roughness - 0.4670 * r2 - 0.1255 * rInv;
	float DG = exp( a * dotNV + b );
	return saturate( DG );
}
vec3 EnvironmentBRDF( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	vec2 fab = texture2D( dfgLUT, vec2( roughness, dotNV ) ).rg;
	return specularColor * fab.x + specularF90 * fab.y;
}
#ifdef USE_IRIDESCENCE
void computeMultiscatteringIridescence( const in vec2 fab, const in vec3 specularColor, const in float specularF90, const in float iridescence, const in vec3 iridescenceF0, inout vec3 singleScatter, inout vec3 multiScatter ) {
#else
void computeMultiscattering( const in vec2 fab, const in vec3 specularColor, const in float specularF90, inout vec3 singleScatter, inout vec3 multiScatter ) {
#endif
	#ifdef USE_IRIDESCENCE
		vec3 Fr = mix( specularColor, iridescenceF0, iridescence );
	#else
		vec3 Fr = specularColor;
	#endif
	vec3 FssEss = Fr * fab.x + specularF90 * fab.y;
	float Ess = fab.x + fab.y;
	float Ems = 1.0 - Ess;
	vec3 Favg = Fr + ( 1.0 - Fr ) * 0.047619;	vec3 Fms = FssEss * Favg / ( 1.0 - Ems * Favg );
	singleScatter += FssEss;
	multiScatter += Fms * Ems;
}
#if NUM_RECT_AREA_LIGHTS > 0
	void RE_Direct_RectArea_Physical( const in RectAreaLight rectAreaLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
		vec3 normal = geometryNormal;
		vec3 viewDir = geometryViewDir;
		vec3 position = geometryPosition;
		vec3 lightPos = rectAreaLight.position;
		vec3 halfWidth = rectAreaLight.halfWidth;
		vec3 halfHeight = rectAreaLight.halfHeight;
		vec3 lightColor = rectAreaLight.color;
		float roughness = material.roughness;
		vec3 rectCoords[ 4 ];
		rectCoords[ 0 ] = lightPos + halfWidth - halfHeight;		rectCoords[ 1 ] = lightPos - halfWidth - halfHeight;
		rectCoords[ 2 ] = lightPos - halfWidth + halfHeight;
		rectCoords[ 3 ] = lightPos + halfWidth + halfHeight;
		vec2 uv = LTC_Uv( normal, viewDir, roughness );
		vec4 t1 = texture2D( ltc_1, uv );
		vec4 t2 = texture2D( ltc_2, uv );
		mat3 mInv = mat3(
			vec3( t1.x, 0, t1.y ),
			vec3(    0, 1,    0 ),
			vec3( t1.z, 0, t1.w )
		);
		vec3 fresnel = ( material.specularColorBlended * t2.x + ( material.specularF90 - material.specularColorBlended ) * t2.y );
		reflectedLight.directSpecular += lightColor * fresnel * LTC_Evaluate( normal, viewDir, position, mInv, rectCoords );
		reflectedLight.directDiffuse += lightColor * material.diffuseContribution * LTC_Evaluate( normal, viewDir, position, mat3( 1.0 ), rectCoords );
		#ifdef USE_CLEARCOAT
			vec3 Ncc = geometryClearcoatNormal;
			vec2 uvClearcoat = LTC_Uv( Ncc, viewDir, material.clearcoatRoughness );
			vec4 t1Clearcoat = texture2D( ltc_1, uvClearcoat );
			vec4 t2Clearcoat = texture2D( ltc_2, uvClearcoat );
			mat3 mInvClearcoat = mat3(
				vec3( t1Clearcoat.x, 0, t1Clearcoat.y ),
				vec3(             0, 1,             0 ),
				vec3( t1Clearcoat.z, 0, t1Clearcoat.w )
			);
			vec3 fresnelClearcoat = material.clearcoatF0 * t2Clearcoat.x + ( material.clearcoatF90 - material.clearcoatF0 ) * t2Clearcoat.y;
			clearcoatSpecularDirect += lightColor * fresnelClearcoat * LTC_Evaluate( Ncc, viewDir, position, mInvClearcoat, rectCoords );
		#endif
	}
#endif
void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	#ifdef USE_CLEARCOAT
		float dotNLcc = saturate( dot( geometryClearcoatNormal, directLight.direction ) );
		vec3 ccIrradiance = dotNLcc * directLight.color;
		clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );
	#endif
	#ifdef USE_SHEEN
 
 		sheenSpecularDirect += irradiance * BRDF_Sheen( directLight.direction, geometryViewDir, geometryNormal, material.sheenColor, material.sheenRoughness );
 
 		float sheenAlbedoV = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
 		float sheenAlbedoL = IBLSheenBRDF( geometryNormal, directLight.direction, material.sheenRoughness );
 
 		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * max( sheenAlbedoV, sheenAlbedoL );
 
 		irradiance *= sheenEnergyComp;
 
 	#endif
	vec3 specularBRDF = BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
	#ifdef USE_RETROREFLECTION
		vec3 retroViewDir = reflect( - geometryViewDir, geometryNormal );
		vec3 retroSpecularBRDF = BRDF_GGX( directLight.direction, retroViewDir, geometryNormal, material );
		specularBRDF = mix( specularBRDF, retroSpecularBRDF, saturate( material.retroreflectivity ) );
	#endif
	reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;
	vec3 halfDir = normalize( directLight.direction + geometryViewDir );
	float dotVH = saturate( dot( geometryViewDir, halfDir ) );
	vec3 F = F_Schlick( material.specularColor, material.specularF90, dotVH );
	#ifdef USE_RETROREFLECTION
		vec3 retroHalfDir = normalize( directLight.direction + retroViewDir );
		float dotRetroVH = saturate( dot( retroViewDir, retroHalfDir ) );
		vec3 retroF = F_Schlick( material.specularColor, material.specularF90, dotRetroVH );
		F = mix( F, retroF, saturate( material.retroreflectivity ) );
	#endif
	#ifdef USE_DIFFUSE_ROUGHNESS
		vec3 diffuseBRDF = BRDF_EON( directLight.direction, geometryViewDir, geometryNormal, material.diffuseColor, material.diffuseRoughness ) * ( 1.0 - material.metalness );
	#else
		vec3 diffuseBRDF = BRDF_Lambert( material.diffuseContribution );
	#endif
	reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );
}
void RE_IndirectDiffuse_Physical( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 singleScattering = vec3( 0.0 );
	vec3 multiScattering = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( material.dfg, material.specularColor, material.specularF90, material.iridescence, material.iridescenceF0Dielectric, singleScattering, multiScattering );
	#else
		computeMultiscattering( material.dfg, material.specularColor, material.specularF90, singleScattering, multiScattering );
	#endif
	#ifdef USE_DIFFUSE_ROUGHNESS
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		vec3 diffuseAlbedo = EON_DirectionalAlbedo( material.diffuseColor, material.diffuseRoughness, dotNV ) * ( 1.0 - material.metalness );
		vec3 diffuse = irradiance * RECIPROCAL_PI * diffuseAlbedo * ( 1.0 - singleScattering - multiScattering );
	#else
		vec3 diffuse = irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - singleScattering - multiScattering );
	#endif
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		sheenSpecularIndirect += irradiance * material.sheenColor * sheenAlbedo * RECIPROCAL_PI;
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		diffuse *= sheenEnergyComp;
	#endif
	reflectedLight.indirectDiffuse += diffuse;
}
void RE_IndirectSpecular_Physical( const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	#ifdef USE_CLEARCOAT
		clearcoatSpecularIndirect += clearcoatRadiance * EnvironmentBRDF( geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness );
	#endif
	#ifdef USE_SHEEN
		sheenSpecularIndirect += irradiance * material.sheenColor * IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness ) * RECIPROCAL_PI;
 	#endif
	vec3 singleScatteringDielectric = vec3( 0.0 );
	vec3 multiScatteringDielectric = vec3( 0.0 );
	vec3 singleScatteringMetallic = vec3( 0.0 );
	vec3 multiScatteringMetallic = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( material.dfg, material.specularColor, material.specularF90, material.iridescence, material.iridescenceF0Dielectric, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscatteringIridescence( material.dfg, material.diffuseColor, material.specularF90, material.iridescence, material.iridescenceF0Metallic, singleScatteringMetallic, multiScatteringMetallic );
	#else
		computeMultiscattering( material.dfg, material.specularColor, material.specularF90, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscattering( material.dfg, material.diffuseColor, material.specularF90, singleScatteringMetallic, multiScatteringMetallic );
	#endif
	vec3 singleScattering = mix( singleScatteringDielectric, singleScatteringMetallic, material.metalness );
	vec3 multiScattering = mix( multiScatteringDielectric, multiScatteringMetallic, material.metalness );
	vec3 totalScatteringDielectric = singleScatteringDielectric + multiScatteringDielectric;
	#ifdef USE_DIFFUSE_ROUGHNESS
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		vec3 diffuse = EON_DirectionalAlbedo( material.diffuseColor, material.diffuseRoughness, dotNV ) * ( 1.0 - material.metalness ) * ( 1.0 - totalScatteringDielectric );
	#else
		vec3 diffuse = material.diffuseContribution * ( 1.0 - totalScatteringDielectric );
	#endif
	vec3 cosineWeightedIrradiance = irradiance * RECIPROCAL_PI;
	vec3 indirectSpecular = radiance * singleScattering;
	indirectSpecular += multiScattering * cosineWeightedIrradiance;
	vec3 indirectDiffuse = diffuse * cosineWeightedIrradiance;
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		indirectSpecular *= sheenEnergyComp;
		indirectDiffuse *= sheenEnergyComp;
	#endif
	reflectedLight.indirectSpecular += indirectSpecular;
	reflectedLight.indirectDiffuse += indirectDiffuse;
}
#define RE_Direct				RE_Direct_Physical
#define RE_Direct_RectArea		RE_Direct_RectArea_Physical
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Physical
#define RE_IndirectSpecular		RE_IndirectSpecular_Physical
float computeSpecularOcclusion( const in float dotNV, const in float ambientOcclusion, const in float roughness ) {
	return saturate( pow( dotNV + ambientOcclusion, exp2( - 16.0 * roughness - 1.0 ) ) - 1.0 + ambientOcclusion );
}`,lights_fragment_begin:`
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
#ifdef USE_CLEARCOAT
	geometryClearcoatNormal = clearcoatNormal;
#endif
#ifdef USE_IRIDESCENCE
	float dotNVi = saturate( dot( normal, geometryViewDir ) );
	if ( material.iridescenceThickness == 0.0 ) {
		material.iridescence = 0.0;
	} else {
		material.iridescence = saturate( material.iridescence );
	}
	if ( material.iridescence > 0.0 ) {
		vec3 iridescenceFresnelDielectric = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.specularColor );
		vec3 iridescenceFresnelMetallic = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.diffuseColor );
		material.iridescenceFresnel = mix( iridescenceFresnelDielectric, iridescenceFresnelMetallic, material.metalness );
		material.iridescenceF0Dielectric = Schlick_to_F0( iridescenceFresnelDielectric, 1.0, dotNVi );
		material.iridescenceF0Metallic = Schlick_to_F0( iridescenceFresnelMetallic, 1.0, dotNVi );
	}
#endif
#ifdef STANDARD
	float dotNVms = saturate( dot( geometryNormal, geometryViewDir ) );
	material.dfg = texture2D( dfgLUT, vec2( material.roughness, dotNVms ) ).rg;
	#if ( NUM_SUN_LIGHTS > 0 || NUM_DIR_LIGHTS > 0 || NUM_POINT_LIGHTS > 0 || NUM_SPOT_LIGHTS > 0 )
		float EssMs = material.dfg.x + material.dfg.y;
		material.multiScatteringCompensation = 1.0 + material.specularColorBlended * ( 1.0 / EssMs - 1.0 );
	#endif
#endif
IncidentLight directLight;
#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
	PointLight pointLight;
	#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		getPointLightInfo( pointLight, geometryPosition, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS ) && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
		pointLightShadow = pointLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )
	SpotLight spotLight;
	vec4 spotColor;
	vec3 spotLightCoord;
	bool inSpotLightMap;
	#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
		spotLight = spotLights[ i ];
		getSpotLightInfo( spotLight, geometryPosition, directLight );
		#if ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#define SPOT_LIGHT_MAP_INDEX UNROLLED_LOOP_INDEX
		#elif ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		#define SPOT_LIGHT_MAP_INDEX NUM_SPOT_LIGHT_MAPS
		#else
		#define SPOT_LIGHT_MAP_INDEX ( UNROLLED_LOOP_INDEX - NUM_SPOT_LIGHT_SHADOWS + NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#endif
		#if ( SPOT_LIGHT_MAP_INDEX < NUM_SPOT_LIGHT_MAPS )
			spotLightCoord = vSpotLightCoord[ i ].xyz / vSpotLightCoord[ i ].w;
			inSpotLightMap = all( lessThan( abs( spotLightCoord * 2. - 1. ), vec3( 1.0 ) ) );
			spotColor = texture2D( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy );
			directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;
		#endif
		#undef SPOT_LIGHT_MAP_INDEX
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		spotLightShadow = spotLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SUN_LIGHTS > 0 ) && defined( RE_Direct )
	SunLight sunLight;
	#if defined( USE_SHADOWMAP ) && NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SUN_LIGHTS; i ++ ) {
		sunLight = sunLights[ i ];
		getSunLightInfo( sunLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SUN_LIGHT_SHADOWS )
		sunLightShadow = sunLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getSunShadow( sunShadowMap[ i ], sunLightShadow, UNROLLED_LOOP_INDEX ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )
	RectAreaLight rectAreaLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_RECT_AREA_LIGHTS; i ++ ) {
		rectAreaLight = rectAreaLights[ i ];
		RE_Direct_RectArea( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if defined( RE_IndirectDiffuse )
	vec3 iblIrradiance = vec3( 0.0 );
	vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
	#if defined( USE_LIGHT_PROBES )
		irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );
	#endif
	#if ( NUM_HEMI_LIGHTS > 0 )
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
			irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_LIGHT_PROBE_GRIDS > 0
		vec3 probeWorldPos = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
		vec3 probeWorldNormal = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix );
		int probeGrid = - 1;
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_LIGHT_PROBE_GRIDS; i ++ ) {
			if ( isInsideLightProbeGrid( probeWorldPos, probeWorldNormal, probesMin[ i ], probesMax[ i ], probesResolution[ i ] ) ) probeGrid = UNROLLED_LOOP_INDEX;
		}
		#pragma unroll_loop_end
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_LIGHT_PROBE_GRIDS; i ++ ) {
			if ( probeGrid == UNROLLED_LOOP_INDEX ) irradiance += getLightProbeGridIrradiance( probesSH[ i ], probesMin[ i ], probesMax[ i ], probesResolution[ i ], probeWorldPos, probeWorldNormal );
		}
		#pragma unroll_loop_end
	#endif
#endif
#if defined( RE_IndirectSpecular )
	vec3 radiance = vec3( 0.0 );
	vec3 clearcoatRadiance = vec3( 0.0 );
#endif`,lights_fragment_maps:`#if defined( RE_IndirectDiffuse )
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
		irradiance += lightMapIrradiance;
	#endif
	#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
		#if defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG )
			iblIrradiance += getIBLIrradiance( geometryNormal );
		#endif
	#endif
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
	#ifdef USE_ANISOTROPY
		vec3 iblRadiance = getIBLAnisotropyRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
	#else
		vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
	#endif
	#ifdef USE_RETROREFLECTION
		#ifdef USE_ANISOTROPY
			vec3 retroIBLRadiance = getIBLAnisotropyRetroRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
		#else
			vec3 retroIBLRadiance = getIBLRetroRadiance( geometryViewDir, geometryNormal, material.roughness );
		#endif
		iblRadiance = mix( iblRadiance, retroIBLRadiance, saturate( material.retroreflectivity ) );
	#endif
	radiance += iblRadiance;
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
	#endif
#endif`,lights_fragment_end:`#if defined( RE_IndirectDiffuse )
	#if defined( LAMBERT ) || defined( PHONG )
		irradiance += iblIrradiance;
	#endif
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,lightprobes_pars_fragment:`#if NUM_LIGHT_PROBE_GRIDS > 0
uniform highp sampler3D probesSH[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesMin[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesMax[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesResolution[ NUM_LIGHT_PROBE_GRIDS ];
bool isInsideLightProbeGrid( vec3 worldPos, vec3 worldNormal, vec3 probesMin, vec3 probesMax, vec3 probesResolution ) {
	vec3 spacing = ( probesMax - probesMin ) / probesResolution;
	vec3 samplePos = worldPos + worldNormal * spacing * 0.5;
	vec3 margin = spacing * 0.01;
	return all( greaterThanEqual( samplePos, probesMin - margin ) ) && all( lessThanEqual( samplePos, probesMax + margin ) );
}
vec3 getLightProbeGridIrradiance( highp sampler3D probesSH, vec3 probesMin, vec3 probesMax, vec3 probesResolution, vec3 worldPos, vec3 worldNormal ) {
	vec3 res = probesResolution;
	vec3 gridRange = probesMax - probesMin;
	vec3 probeSpacing = gridRange / res;
	vec3 samplePos = worldPos + worldNormal * probeSpacing * 0.5;
	vec3 uvw = clamp( ( samplePos - probesMin ) / gridRange, 0.5 / res, 1.0 - 0.5 / res );
	float nz          = res.z;
	float paddedSlices = nz + 2.0;
	float atlasDepth  = 7.0 * paddedSlices;
	float uvZBase     = uvw.z * nz + 1.0;
	vec4 s0 = texture( probesSH, vec3( uvw.xy, ( uvZBase                       ) / atlasDepth ) );
	vec4 s1 = texture( probesSH, vec3( uvw.xy, ( uvZBase +       paddedSlices   ) / atlasDepth ) );
	vec4 s2 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 2.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s3 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 3.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s4 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 4.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s5 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 5.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s6 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 6.0 * paddedSlices   ) / atlasDepth ) );
	vec3 c0 = s0.xyz;
	vec3 c1 = vec3( s0.w, s1.xy );
	vec3 c2 = vec3( s1.zw, s2.x );
	vec3 c3 = s2.yzw;
	vec3 c4 = s3.xyz;
	vec3 c5 = vec3( s3.w, s4.xy );
	vec3 c6 = vec3( s4.zw, s5.x );
	vec3 c7 = s5.yzw;
	vec3 c8 = s6.xyz;
	float x = worldNormal.x, y = worldNormal.y, z = worldNormal.z;
	vec3 result = c0 * 0.886227;
	result += c1 * 2.0 * 0.511664 * y;
	result += c2 * 2.0 * 0.511664 * z;
	result += c3 * 2.0 * 0.511664 * x;
	result += c4 * 2.0 * 0.429043 * x * y;
	result += c5 * 2.0 * 0.429043 * y * z;
	result += c6 * ( 0.743125 * z * z - 0.247708 );
	result += c7 * 2.0 * 0.429043 * x * z;
	result += c8 * 0.429043 * ( x * x - y * y );
	return max( result, vec3( 0.0 ) );
}
#endif`,logdepthbuf_fragment:`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,logdepthbuf_pars_fragment:`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,logdepthbuf_pars_vertex:`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,logdepthbuf_vertex:`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	vFragDepth = 1.0 + gl_Position.w;
	vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
#endif`,map_fragment:`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,map_pars_fragment:`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,map_particle_fragment:`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
	#if defined( USE_POINTS_UV )
		vec2 uv = vUv;
	#else
		vec2 uv = ( uvTransform * vec3( gl_PointCoord.x, 1.0 - gl_PointCoord.y, 1 ) ).xy;
	#endif
#endif
#ifdef USE_MAP
	diffuseColor *= texture2D( map, uv );
#endif
#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, uv ).g;
#endif`,map_particle_pars_fragment:`#if defined( USE_POINTS_UV )
	varying vec2 vUv;
#else
	#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
		uniform mat3 uvTransform;
	#endif
#endif
#ifdef USE_MAP
	uniform sampler2D map;
#endif
#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,metalnessmap_fragment:`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,metalnessmap_pars_fragment:`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,morphinstance_vertex:`#ifdef USE_INSTANCING_MORPH
	float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	float morphTargetBaseInfluence = texelFetch( morphTexture, ivec2( 0, gl_InstanceID ), 0 ).r;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		morphTargetInfluences[i] =  texelFetch( morphTexture, ivec2( i + 1, gl_InstanceID ), 0 ).r;
	}
#endif`,morphcolor_vertex:`#if defined( USE_MORPHCOLORS )
	#if defined( USE_COLOR_ALPHA )
		vColor *= morphTargetBaseInfluence;
	#elif defined( USE_COLOR )
		vColor.rgb *= morphTargetBaseInfluence;
	#endif
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor.rgb += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,morphnormal_vertex:`#ifdef USE_MORPHNORMALS
	objectNormal *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,morphtarget_pars_vertex:`#ifdef USE_MORPHTARGETS
	#ifndef USE_INSTANCING_MORPH
		uniform float morphTargetBaseInfluence;
		uniform float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	#endif
	uniform sampler2DArray morphTargetsTexture;
	uniform ivec2 morphTargetsTextureSize;
	vec4 getMorph( const in int vertexIndex, const in int morphTargetIndex, const in int offset ) {
		int texelIndex = vertexIndex * MORPHTARGETS_TEXTURE_STRIDE + offset;
		int y = texelIndex / morphTargetsTextureSize.x;
		int x = texelIndex - y * morphTargetsTextureSize.x;
		ivec3 morphUV = ivec3( x, y, morphTargetIndex );
		return texelFetch( morphTargetsTexture, morphUV, 0 );
	}
#endif`,morphtarget_vertex:`#ifdef USE_MORPHTARGETS
	transformed *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,normal_fragment_begin:`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
#ifdef FLAT_SHADED
	vec3 fdx = dFdx( vViewPosition );
	vec3 fdy = dFdy( vViewPosition );
	vec3 normal = normalize( cross( fdx, fdy ) );
#else
	vec3 normal = normalize( vNormal );
	#ifdef DOUBLE_SIDED
		normal *= faceDirection;
	#endif
#endif
#if defined( USE_NORMALMAP_TANGENTSPACE ) || defined( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY )
	#ifdef USE_TANGENT
		mat3 tbn = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn = getTangentFrame( - vViewPosition, normal,
		#if defined( USE_NORMALMAP )
			vNormalMapUv
		#elif defined( USE_CLEARCOAT_NORMALMAP )
			vClearcoatNormalMapUv
		#else
			vUv
		#endif
		);
	#endif
	#ifdef DOUBLE_SIDED
		tbn[0] *= faceDirection;
		tbn[1] *= faceDirection;
	#endif
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	#ifdef USE_TANGENT
		mat3 tbn2 = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn2 = getTangentFrame( - vViewPosition, normal, vClearcoatNormalMapUv );
	#endif
	#ifdef DOUBLE_SIDED
		tbn2[0] *= faceDirection;
		tbn2[1] *= faceDirection;
	#endif
#endif
vec3 nonPerturbedNormal = normal;`,normal_fragment_maps:`#ifdef USE_NORMALMAP_OBJECTSPACE
	normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#ifdef FLIP_SIDED
		normal = - normal;
	#endif
	#ifdef DOUBLE_SIDED
		normal = normal * faceDirection;
	#endif
	normal = normalize( normalMatrix * normal );
#elif defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#if defined( USE_PACKED_NORMALMAP )
		mapN = vec3( mapN.xy, sqrt( saturate( 1.0 - dot( mapN.xy, mapN.xy ) ) ) );
	#endif
	mapN.xy *= normalScale;
	normal = normalize( tbn * mapN );
#elif defined( USE_BUMPMAP )
	normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
#endif`,normal_pars_fragment:`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,normal_pars_vertex:`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,normal_vertex:`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
		#ifdef FLIP_SIDED
			vBitangent = - vBitangent;
		#endif
	#endif
#endif`,normalmap_pars_fragment:`#ifdef USE_NORMALMAP
	uniform sampler2D normalMap;
	uniform vec2 normalScale;
#endif
#ifdef USE_NORMALMAP_OBJECTSPACE
	uniform mat3 normalMatrix;
#endif
#if ! defined ( USE_TANGENT ) && ( defined ( USE_NORMALMAP_TANGENTSPACE ) || defined ( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY ) )
	mat3 getTangentFrame( vec3 eye_pos, vec3 surf_norm, vec2 uv ) {
		vec3 q0 = dFdx( eye_pos.xyz );
		vec3 q1 = dFdy( eye_pos.xyz );
		vec2 st0 = dFdx( uv.st );
		vec2 st1 = dFdy( uv.st );
		vec3 N = surf_norm;
		vec3 q1perp = cross( q1, N );
		vec3 q0perp = cross( N, q0 );
		vec3 T = q1perp * st0.x + q0perp * st1.x;
		vec3 B = q1perp * st0.y + q0perp * st1.y;
		float det = max( dot( T, T ), dot( B, B ) );
		float scale = ( det == 0.0 ) ? 0.0 : inversesqrt( det );
		return mat3( T * scale, B * scale, N );
	}
#endif`,clearcoat_normal_fragment_begin:`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,clearcoat_normal_fragment_maps:`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,clearcoat_pars_fragment:`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,iridescence_pars_fragment:`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,opaque_fragment:`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,packing:`vec3 packNormalToRGB( const in vec3 normal ) {
	return normalize( normal ) * 0.5 + 0.5;
}
vec3 unpackRGBToNormal( const in vec3 rgb ) {
	return 2.0 * rgb.xyz - 1.0;
}
const float PackUpscale = 256. / 255.;const float UnpackDownscale = 255. / 256.;const float ShiftRight8 = 1. / 256.;
const float Inv255 = 1. / 255.;
const vec4 PackFactors = vec4( 1.0, 256.0, 256.0 * 256.0, 256.0 * 256.0 * 256.0 );
const vec2 UnpackFactors2 = vec2( UnpackDownscale, 1.0 / PackFactors.g );
const vec3 UnpackFactors3 = vec3( UnpackDownscale / PackFactors.rg, 1.0 / PackFactors.b );
const vec4 UnpackFactors4 = vec4( UnpackDownscale / PackFactors.rgb, 1.0 / PackFactors.a );
vec4 packDepthToRGBA( const in float v ) {
	if( v <= 0.0 )
		return vec4( 0., 0., 0., 0. );
	if( v >= 1.0 )
		return vec4( 1., 1., 1., 1. );
	float vuf;
	float af = modf( v * PackFactors.a, vuf );
	float bf = modf( vuf * ShiftRight8, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec4( vuf * Inv255, gf * PackUpscale, bf * PackUpscale, af );
}
vec3 packDepthToRGB( const in float v ) {
	if( v <= 0.0 )
		return vec3( 0., 0., 0. );
	if( v >= 1.0 )
		return vec3( 1., 1., 1. );
	float vuf;
	float bf = modf( v * PackFactors.b, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec3( vuf * Inv255, gf * PackUpscale, bf );
}
vec2 packDepthToRG( const in float v ) {
	if( v <= 0.0 )
		return vec2( 0., 0. );
	if( v >= 1.0 )
		return vec2( 1., 1. );
	float vuf;
	float gf = modf( v * 256., vuf );
	return vec2( vuf * Inv255, gf );
}
float unpackRGBAToDepth( const in vec4 v ) {
	return dot( v, UnpackFactors4 );
}
float unpackRGBToDepth( const in vec3 v ) {
	return dot( v, UnpackFactors3 );
}
float unpackRGToDepth( const in vec2 v ) {
	return v.r * UnpackFactors2.r + v.g * UnpackFactors2.g;
}
vec4 pack2HalfToRGBA( const in vec2 v ) {
	vec4 r = vec4( v.x, fract( v.x * 255.0 ), v.y, fract( v.y * 255.0 ) );
	return vec4( r.x - r.y / 255.0, r.y, r.z - r.w / 255.0, r.w );
}
vec2 unpackRGBATo2Half( const in vec4 v ) {
	return vec2( v.x + ( v.y / 255.0 ), v.z + ( v.w / 255.0 ) );
}
float viewZToOrthographicDepth( const in float viewZ, const in float near, const in float far ) {
	return ( viewZ + near ) / ( near - far );
}
float orthographicDepthToViewZ( const in float depth, const in float near, const in float far ) {
	#ifdef USE_REVERSED_DEPTH_BUFFER
	
		return depth * ( far - near ) - far;
	#else
		return depth * ( near - far ) - near;
	#endif
}
float viewZToPerspectiveDepth( const in float viewZ, const in float near, const in float far ) {
	return ( ( near + viewZ ) * far ) / ( ( far - near ) * viewZ );
}
float perspectiveDepthToViewZ( const in float depth, const in float near, const in float far ) {
	
	#ifdef USE_REVERSED_DEPTH_BUFFER
		return ( near * far ) / ( ( near - far ) * depth - near );
	#else
		return ( near * far ) / ( ( far - near ) * depth - far );
	#endif
}`,premultiplied_alpha_fragment:`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,project_vertex:`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,dithering_fragment:`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,dithering_pars_fragment:`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,roughnessmap_fragment:`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,roughnessmap_pars_fragment:`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,shadowmap_pars_fragment:`#if NUM_SPOT_LIGHT_COORDS > 0
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#if NUM_SPOT_LIGHT_MAPS > 0
	uniform sampler2D spotLightMap[ NUM_SPOT_LIGHT_MAPS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
		#define SUN_LIGHT_CASCADES 2
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ];
		#else
			uniform sampler2D sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ];
		#endif
		uniform mat4 sunShadowMatrix[ NUM_SUN_LIGHT_SHADOWS * SUN_LIGHT_CASCADES ];
		uniform vec4 sunShadowCascade[ NUM_SUN_LIGHT_SHADOWS * SUN_LIGHT_CASCADES ];
		varying vec4 vSunShadowWorldPosition;
		varying vec3 vSunShadowWorldNormal;
		struct SunLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SunLightShadow sunLightShadows[ NUM_SUN_LIGHT_SHADOWS ];
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#else
			uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#endif
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#else
			uniform sampler2D spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#endif
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform samplerCubeShadow pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#elif defined( SHADOWMAP_TYPE_BASIC )
			uniform samplerCube pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#endif
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float interleavedGradientNoise( vec2 position ) {
			return fract( 52.9829189 * fract( dot( position, vec2( 0.06711056, 0.00583715 ) ) ) );
		}
		vec2 vogelDiskSample( int sampleIndex, int samplesCount, float phi ) {
			const float goldenAngle = 2.399963229728653;
			float r = sqrt( ( float( sampleIndex ) + 0.5 ) / float( samplesCount ) );
			float theta = float( sampleIndex ) * goldenAngle + phi;
			return vec2( cos( theta ), sin( theta ) ) * r;
		}
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
				vec2 radius = shadowRadius * texelSize;
				float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
				shadow = (
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 0, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 1, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 2, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 3, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 4, 5, phi ) * radius, shadowCoord.z ) )
				) * 0.2;
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#elif defined( SHADOWMAP_TYPE_VSM )
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 distribution = texture2D( shadowMap, shadowCoord.xy ).rg;
				float mean = distribution.x;
				float variance = distribution.y * distribution.y;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					float hard_shadow = step( mean, shadowCoord.z );
				#else
					float hard_shadow = step( shadowCoord.z, mean );
				#endif
				
				if ( hard_shadow == 1.0 ) {
					shadow = 1.0;
				} else {
					variance = max( variance, 0.0000001 );
					float d = shadowCoord.z - mean;
					float p_max = variance / ( variance + d * d );
					p_max = clamp( ( p_max - 0.3 ) / 0.65, 0.0, 1.0 );
					shadow = max( hard_shadow, p_max );
				}
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#else
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				float depth = texture2D( shadowMap, shadowCoord.xy ).r;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					shadow = step( depth, shadowCoord.z );
				#else
					shadow = step( shadowCoord.z, depth );
				#endif
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#endif
	#if NUM_SUN_LIGHT_SHADOWS > 0
		float getSunShadow(
			#if defined( SHADOWMAP_TYPE_PCF )
				sampler2DShadow shadowMap,
			#else
				sampler2D shadowMap,
			#endif
			SunLightShadow sunLightShadow,
			int shadowIndex
		) {
			vec4 shadowWorldPosition = vec4( vSunShadowWorldPosition.xyz + vSunShadowWorldNormal * sunLightShadow.shadowNormalBias, 1.0 );
			float viewDepth = vSunShadowWorldPosition.w;
			int cascadeOffset = shadowIndex * SUN_LIGHT_CASCADES;
			float shadow = 1.0;
			for ( int i = SUN_LIGHT_CASCADES - 1; i >= 0; i -- ) {
				vec4 cascade = sunShadowCascade[ cascadeOffset + i ];
				if ( viewDepth >= cascade.x && viewDepth < cascade.y ) {
					float cascadeShadow = getShadow(
						shadowMap,
						sunLightShadow.shadowMapSize,
						sunLightShadow.shadowIntensity,
						sunLightShadow.shadowBias,
						sunLightShadow.shadowRadius,
						sunShadowMatrix[ cascadeOffset + i ] * shadowWorldPosition
					);
					shadow = mix( cascadeShadow, shadow, smoothstep( cascade.z, cascade.y, viewDepth ) );
				}
			}
			return shadow;
		}
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
	#if defined( SHADOWMAP_TYPE_PCF )
	float getPointShadow( samplerCubeShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 bd3D = normalize( lightToPosition );
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			float lightDistance = length( lightToPosition );
			float depthRange = shadowCameraFar - shadowCameraNear;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				float depthA = - shadowCameraNear / depthRange - shadowBias;
				float depthB = shadowCameraNear * shadowCameraFar / ( depthRange * lightDistance );
			#else
				float depthA = shadowCameraFar / depthRange + shadowBias;
				float depthB = - shadowCameraNear * shadowCameraFar / ( depthRange * lightDistance );
			#endif
			float texelSize = shadowRadius / shadowMapSize.x;
			vec3 absDir = abs( bd3D );
			vec3 tangent = absDir.x > absDir.z ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 );
			tangent = normalize( cross( bd3D, tangent ) );
			vec3 bitangent = cross( bd3D, tangent );
			float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
			shadow = 0.0;
			for ( int i = 0; i < 5; i ++ ) {
				vec2 offset = vogelDiskSample( i, 5, phi );
				vec3 direction = bd3D + ( tangent * offset.x + bitangent * offset.y ) * texelSize;
				vec3 absDirection = abs( direction );
				float dp = depthA + depthB / max( max( absDirection.x, absDirection.y ), absDirection.z );
				shadow += texture( shadowMap, vec4( direction, dp ) );
			}
			shadow *= 0.2;
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#elif defined( SHADOWMAP_TYPE_BASIC )
	float getPointShadow( samplerCube shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			float dp = ( shadowCameraFar * ( viewSpaceZ - shadowCameraNear ) ) / ( viewSpaceZ * ( shadowCameraFar - shadowCameraNear ) );
			dp += shadowBias;
			vec3 bd3D = normalize( lightToPosition );
			float depth = textureCube( shadowMap, bd3D ).r;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				depth = 1.0 - depth;
			#endif
			shadow = step( dp, depth );
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#endif
	#endif
#endif`,shadowmap_pars_vertex:`#if NUM_SPOT_LIGHT_COORDS > 0
	uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
		varying vec4 vSunShadowWorldPosition;
		varying vec3 vSunShadowWorldNormal;
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform mat4 pointShadowMatrix[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
#endif`,shadowmap_vertex:`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_SUN_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
	#ifdef HAS_NORMAL
		vec3 shadowWorldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
	#else
		vec3 shadowWorldNormal = vec3( 0.0 );
	#endif
	vec4 shadowWorldPosition;
#endif
#if defined( USE_SHADOWMAP )
	#if NUM_SUN_LIGHT_SHADOWS > 0
		vSunShadowWorldPosition = vec4( worldPosition.xyz, - mvPosition.z );
		vSunShadowWorldNormal = shadowWorldNormal;
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );
			vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * pointLightShadows[ i ].shadowNormalBias, 0 );
			vPointShadowCoord[ i ] = pointShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
#endif
#if NUM_SPOT_LIGHT_COORDS > 0
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {
		shadowWorldPosition = worldPosition;
		#if ( defined( USE_SHADOWMAP ) && UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
			shadowWorldPosition.xyz += shadowWorldNormal * spotLightShadows[ i ].shadowNormalBias;
		#endif
		vSpotLightCoord[ i ] = spotLightMatrix[ i ] * shadowWorldPosition;
	}
	#pragma unroll_loop_end
#endif`,shadowmask_pars_fragment:`float getShadowMask() {
	float shadow = 1.0;
	#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SUN_LIGHT_SHADOWS; i ++ ) {
		sunLight = sunLightShadows[ i ];
		shadow *= receiveShadow ? getSunShadow( sunShadowMap[ i ], sunLight, UNROLLED_LOOP_INDEX ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
		directionalLight = directionalLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLight.shadowMapSize, directionalLight.shadowIntensity, directionalLight.shadowBias, directionalLight.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
		spotLight = spotLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( spotShadowMap[ i ], spotLight.shadowMapSize, spotLight.shadowIntensity, spotLight.shadowBias, spotLight.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0 && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
	PointLightShadow pointLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
		pointLight = pointLightShadows[ i ];
		shadow *= receiveShadow ? getPointShadow( pointShadowMap[ i ], pointLight.shadowMapSize, pointLight.shadowIntensity, pointLight.shadowBias, pointLight.shadowRadius, vPointShadowCoord[ i ], pointLight.shadowCameraNear, pointLight.shadowCameraFar ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#endif
	return shadow;
}`,skinbase_vertex:`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,skinning_pars_vertex:`#ifdef USE_SKINNING
	uniform mat4 bindMatrix;
	uniform mat4 bindMatrixInverse;
	uniform highp sampler2D boneTexture;
	mat4 getBoneMatrix( const in float i ) {
		int size = textureSize( boneTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( boneTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( boneTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( boneTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( boneTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
#endif`,skinning_vertex:`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,skinnormal_vertex:`#ifdef USE_SKINNING
	mat4 skinMatrix = mat4( 0.0 );
	skinMatrix += skinWeight.x * boneMatX;
	skinMatrix += skinWeight.y * boneMatY;
	skinMatrix += skinWeight.z * boneMatZ;
	skinMatrix += skinWeight.w * boneMatW;
	skinMatrix = bindMatrixInverse * skinMatrix * bindMatrix;
	objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;
	#ifdef USE_TANGENT
		objectTangent = vec4( skinMatrix * vec4( objectTangent, 0.0 ) ).xyz;
	#endif
#endif`,specularmap_fragment:`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,specularmap_pars_fragment:`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,tonemapping_fragment:`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,tonemapping_pars_fragment:`#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
uniform float toneMappingExposure;
vec3 LinearToneMapping( vec3 color ) {
	return saturate( toneMappingExposure * color );
}
vec3 ReinhardToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	return saturate( color / ( vec3( 1.0 ) + color ) );
}
vec3 CineonToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	color = max( vec3( 0.0 ), color - 0.004 );
	return pow( ( color * ( 6.2 * color + 0.5 ) ) / ( color * ( 6.2 * color + 1.7 ) + 0.06 ), vec3( 2.2 ) );
}
vec3 RRTAndODTFit( vec3 v ) {
	vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
	vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
	return a / b;
}
vec3 ACESFilmicToneMapping( vec3 color ) {
	const mat3 ACESInputMat = mat3(
		vec3( 0.59719, 0.07600, 0.02840 ),		vec3( 0.35458, 0.90834, 0.13383 ),
		vec3( 0.04823, 0.01566, 0.83777 )
	);
	const mat3 ACESOutputMat = mat3(
		vec3(  1.60475, -0.10208, -0.00327 ),		vec3( -0.53108,  1.10813, -0.07276 ),
		vec3( -0.07367, -0.00605,  1.07602 )
	);
	color *= toneMappingExposure / 0.6;
	color = ACESInputMat * color;
	color = RRTAndODTFit( color );
	color = ACESOutputMat * color;
	return saturate( color );
}
const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(
	vec3( 1.6605, - 0.1246, - 0.0182 ),
	vec3( - 0.5876, 1.1329, - 0.1006 ),
	vec3( - 0.0728, - 0.0083, 1.1187 )
);
const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(
	vec3( 0.6274, 0.0691, 0.0164 ),
	vec3( 0.3293, 0.9195, 0.0880 ),
	vec3( 0.0433, 0.0113, 0.8956 )
);
vec3 agxDefaultContrastApprox( vec3 x ) {
	vec3 x2 = x * x;
	vec3 x4 = x2 * x2;
	return + 15.5 * x4 * x2
		- 40.14 * x4 * x
		+ 31.96 * x4
		- 6.868 * x2 * x
		+ 0.4298 * x2
		+ 0.1191 * x
		- 0.00232;
}
vec3 AgXToneMapping( vec3 color ) {
	const mat3 AgXInsetMatrix = mat3(
		vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
		vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
		vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 )
	);
	const mat3 AgXOutsetMatrix = mat3(
		vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ),
		vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ),
		vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 )
	);
	const float AgxMinEv = - 12.47393;	const float AgxMaxEv = 4.026069;
	color *= toneMappingExposure;
	color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;
	color = AgXInsetMatrix * color;
	color = max( color, 1e-10 );	color = log2( color );
	color = ( color - AgxMinEv ) / ( AgxMaxEv - AgxMinEv );
	color = clamp( color, 0.0, 1.0 );
	color = agxDefaultContrastApprox( color );
	color = AgXOutsetMatrix * color;
	color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );
	color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
	color = clamp( color, 0.0, 1.0 );
	return color;
}
vec3 NeutralToneMapping( vec3 color ) {
	const float StartCompression = 0.8 - 0.04;
	const float Desaturation = 0.15;
	color *= toneMappingExposure;
	float x = min( color.r, min( color.g, color.b ) );
	float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
	color -= offset;
	float peak = max( color.r, max( color.g, color.b ) );
	if ( peak < StartCompression ) return color;
	float d = 1. - StartCompression;
	float newPeak = 1. - d * d / ( peak + d - StartCompression );
	color *= newPeak / peak;
	float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
	return mix( color, vec3( newPeak ), g );
}
vec3 CustomToneMapping( vec3 color ) { return color; }`,transmission_fragment:`#ifdef USE_TRANSMISSION
	material.transmission = transmission;
	material.transmissionAlpha = 1.0;
	material.thickness = thickness;
	material.attenuationDistance = attenuationDistance;
	material.attenuationColor = attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		material.transmission *= texture2D( transmissionMap, vTransmissionMapUv ).r;
	#endif
	#ifdef USE_THICKNESSMAP
		material.thickness *= texture2D( thicknessMap, vThicknessMapUv ).g;
	#endif
	vec3 pos = vWorldPosition;
	vec3 v = normalize( cameraPosition - pos );
	vec3 n = transformNormalByInverseViewMatrix( normal, viewMatrix );
	vec4 transmitted = getIBLVolumeRefraction(
		n, v, material.roughness, material.diffuseContribution, material.specularColorBlended, material.specularF90,
		pos, modelMatrix, viewMatrix, projectionMatrix, material.dispersion, material.ior, material.thickness,
		material.attenuationColor, material.attenuationDistance );
	material.transmissionAlpha = mix( material.transmissionAlpha, transmitted.a, material.transmission );
	totalDiffuse = mix( totalDiffuse, transmitted.rgb, material.transmission );
#endif`,transmission_pars_fragment:`#ifdef USE_TRANSMISSION
	uniform float transmission;
	uniform float thickness;
	uniform float attenuationDistance;
	uniform vec3 attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		uniform sampler2D transmissionMap;
	#endif
	#ifdef USE_THICKNESSMAP
		uniform sampler2D thicknessMap;
	#endif
	uniform vec2 transmissionSamplerSize;
	uniform sampler2D transmissionSamplerMap;
	uniform mat4 modelMatrix;
	uniform mat4 projectionMatrix;
	varying vec3 vWorldPosition;
	float w0( float a ) {
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - a + 3.0 ) - 3.0 ) + 1.0 );
	}
	float w1( float a ) {
		return ( 1.0 / 6.0 ) * ( a *  a * ( 3.0 * a - 6.0 ) + 4.0 );
	}
	float w2( float a ){
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - 3.0 * a + 3.0 ) + 3.0 ) + 1.0 );
	}
	float w3( float a ) {
		return ( 1.0 / 6.0 ) * ( a * a * a );
	}
	float g0( float a ) {
		return w0( a ) + w1( a );
	}
	float g1( float a ) {
		return w2( a ) + w3( a );
	}
	float h0( float a ) {
		return - 1.0 + w1( a ) / ( w0( a ) + w1( a ) );
	}
	float h1( float a ) {
		return 1.0 + w3( a ) / ( w2( a ) + w3( a ) );
	}
	vec4 bicubic( sampler2D tex, vec2 uv, vec4 texelSize, float lod ) {
		uv = uv * texelSize.zw + 0.5;
		vec2 iuv = floor( uv );
		vec2 fuv = fract( uv );
		float g0x = g0( fuv.x );
		float g1x = g1( fuv.x );
		float h0x = h0( fuv.x );
		float h1x = h1( fuv.x );
		float h0y = h0( fuv.y );
		float h1y = h1( fuv.y );
		vec2 p0 = ( vec2( iuv.x + h0x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p1 = ( vec2( iuv.x + h1x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p2 = ( vec2( iuv.x + h0x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		vec2 p3 = ( vec2( iuv.x + h1x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		return g0( fuv.y ) * ( g0x * textureLod( tex, p0, lod ) + g1x * textureLod( tex, p1, lod ) ) +
			g1( fuv.y ) * ( g0x * textureLod( tex, p2, lod ) + g1x * textureLod( tex, p3, lod ) );
	}
	vec4 textureBicubic( sampler2D sampler, vec2 uv, float lod ) {
		vec2 fLodSize = vec2( textureSize( sampler, int( lod ) ) );
		vec2 cLodSize = vec2( textureSize( sampler, int( lod + 1.0 ) ) );
		vec2 fLodSizeInv = 1.0 / fLodSize;
		vec2 cLodSizeInv = 1.0 / cLodSize;
		vec4 fSample = bicubic( sampler, uv, vec4( fLodSizeInv, fLodSize ), floor( lod ) );
		vec4 cSample = bicubic( sampler, uv, vec4( cLodSizeInv, cLodSize ), ceil( lod ) );
		return mix( fSample, cSample, fract( lod ) );
	}
	vec3 getVolumeTransmissionRay( const in vec3 n, const in vec3 v, const in float thickness, const in float ior, const in mat4 modelMatrix ) {
		vec3 refractionVector = refract( - v, normalize( n ), 1.0 / ior );
		vec3 modelScale;
		modelScale.x = length( vec3( modelMatrix[ 0 ].xyz ) );
		modelScale.y = length( vec3( modelMatrix[ 1 ].xyz ) );
		modelScale.z = length( vec3( modelMatrix[ 2 ].xyz ) );
		return normalize( refractionVector ) * thickness * modelScale;
	}
	float applyIorToRoughness( const in float roughness, const in float ior ) {
		return roughness * clamp( ior * 2.0 - 2.0, 0.0, 1.0 );
	}
	vec4 getTransmissionSample( const in vec2 fragCoord, const in float roughness, const in float ior ) {
		float lod = log2( transmissionSamplerSize.x ) * applyIorToRoughness( roughness, ior );
		return textureBicubic( transmissionSamplerMap, fragCoord.xy, lod );
	}
	vec3 volumeAttenuation( const in float transmissionDistance, const in vec3 attenuationColor, const in float attenuationDistance ) {
		if ( isinf( attenuationDistance ) ) {
			return vec3( 1.0 );
		} else {
			vec3 attenuationCoefficient = -log( attenuationColor ) / attenuationDistance;
			vec3 transmittance = exp( - attenuationCoefficient * transmissionDistance );			return transmittance;
		}
	}
	vec4 getIBLVolumeRefraction( const in vec3 n, const in vec3 v, const in float roughness, const in vec3 diffuseColor,
		const in vec3 specularColor, const in float specularF90, const in vec3 position, const in mat4 modelMatrix,
		const in mat4 viewMatrix, const in mat4 projMatrix, const in float dispersion, const in float ior, const in float thickness,
		const in vec3 attenuationColor, const in float attenuationDistance ) {
		vec4 transmittedLight;
		vec3 transmittance;
		#ifdef USE_DISPERSION
			float halfSpread = ( ior - 1.0 ) * 0.025 * dispersion;
			vec3 iors = vec3( ior - halfSpread, ior, ior + halfSpread );
			for ( int i = 0; i < 3; i ++ ) {
				vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, iors[ i ], modelMatrix );
				vec3 refractedRayExit = position + transmissionRay;
				vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
				vec2 refractionCoords = ndcPos.xy / ndcPos.w;
				refractionCoords += 1.0;
				refractionCoords /= 2.0;
				vec4 transmissionSample = getTransmissionSample( refractionCoords, roughness, iors[ i ] );
				transmittedLight[ i ] = transmissionSample[ i ];
				transmittedLight.a += transmissionSample.a;
				transmittance[ i ] = diffuseColor[ i ] * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance )[ i ];
			}
			transmittedLight.a /= 3.0;
		#else
			vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, ior, modelMatrix );
			vec3 refractedRayExit = position + transmissionRay;
			vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
			vec2 refractionCoords = ndcPos.xy / ndcPos.w;
			refractionCoords += 1.0;
			refractionCoords /= 2.0;
			transmittedLight = getTransmissionSample( refractionCoords, roughness, ior );
			transmittance = diffuseColor * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance );
		#endif
		vec3 attenuatedColor = transmittance * transmittedLight.rgb;
		vec3 F = EnvironmentBRDF( n, v, specularColor, specularF90, roughness );
		float transmittanceFactor = ( transmittance.r + transmittance.g + transmittance.b ) / 3.0;
		return vec4( ( 1.0 - F ) * attenuatedColor, 1.0 - ( 1.0 - transmittedLight.a ) * transmittanceFactor );
	}
#endif`,uv_pars_fragment:`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	varying vec2 vDiffuseRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_SPECULARMAP
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,uv_pars_vertex:`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	uniform mat3 mapTransform;
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	uniform mat3 alphaMapTransform;
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	uniform mat3 lightMapTransform;
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	uniform mat3 aoMapTransform;
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	uniform mat3 bumpMapTransform;
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	uniform mat3 normalMapTransform;
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_DISPLACEMENTMAP
	uniform mat3 displacementMapTransform;
	varying vec2 vDisplacementMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	uniform mat3 emissiveMapTransform;
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	uniform mat3 metalnessMapTransform;
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	uniform mat3 roughnessMapTransform;
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	uniform mat3 diffuseRoughnessMapTransform;
	varying vec2 vDiffuseRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	uniform mat3 anisotropyMapTransform;
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	uniform mat3 clearcoatMapTransform;
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform mat3 clearcoatNormalMapTransform;
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform mat3 clearcoatRoughnessMapTransform;
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	uniform mat3 sheenColorMapTransform;
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	uniform mat3 sheenRoughnessMapTransform;
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	uniform mat3 iridescenceMapTransform;
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform mat3 iridescenceThicknessMapTransform;
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SPECULARMAP
	uniform mat3 specularMapTransform;
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	uniform mat3 specularColorMapTransform;
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	uniform mat3 specularIntensityMapTransform;
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,uv_vertex:`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	vUv = vec3( uv, 1 ).xy;
#endif
#ifdef USE_MAP
	vMapUv = ( mapTransform * vec3( MAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ALPHAMAP
	vAlphaMapUv = ( alphaMapTransform * vec3( ALPHAMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_LIGHTMAP
	vLightMapUv = ( lightMapTransform * vec3( LIGHTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_AOMAP
	vAoMapUv = ( aoMapTransform * vec3( AOMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_BUMPMAP
	vBumpMapUv = ( bumpMapTransform * vec3( BUMPMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_NORMALMAP
	vNormalMapUv = ( normalMapTransform * vec3( NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DISPLACEMENTMAP
	vDisplacementMapUv = ( displacementMapTransform * vec3( DISPLACEMENTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_EMISSIVEMAP
	vEmissiveMapUv = ( emissiveMapTransform * vec3( EMISSIVEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_METALNESSMAP
	vMetalnessMapUv = ( metalnessMapTransform * vec3( METALNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ROUGHNESSMAP
	vRoughnessMapUv = ( roughnessMapTransform * vec3( ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	vDiffuseRoughnessMapUv = ( diffuseRoughnessMapTransform * vec3( DIFFUSE_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ANISOTROPYMAP
	vAnisotropyMapUv = ( anisotropyMapTransform * vec3( ANISOTROPYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOATMAP
	vClearcoatMapUv = ( clearcoatMapTransform * vec3( CLEARCOATMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	vClearcoatNormalMapUv = ( clearcoatNormalMapTransform * vec3( CLEARCOAT_NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	vClearcoatRoughnessMapUv = ( clearcoatRoughnessMapTransform * vec3( CLEARCOAT_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCEMAP
	vIridescenceMapUv = ( iridescenceMapTransform * vec3( IRIDESCENCEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	vIridescenceThicknessMapUv = ( iridescenceThicknessMapTransform * vec3( IRIDESCENCE_THICKNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_COLORMAP
	vSheenColorMapUv = ( sheenColorMapTransform * vec3( SHEEN_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	vSheenRoughnessMapUv = ( sheenRoughnessMapTransform * vec3( SHEEN_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULARMAP
	vSpecularMapUv = ( specularMapTransform * vec3( SPECULARMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_COLORMAP
	vSpecularColorMapUv = ( specularColorMapTransform * vec3( SPECULAR_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	vSpecularIntensityMapUv = ( specularIntensityMapTransform * vec3( SPECULAR_INTENSITYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_TRANSMISSIONMAP
	vTransmissionMapUv = ( transmissionMapTransform * vec3( TRANSMISSIONMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_THICKNESSMAP
	vThicknessMapUv = ( thicknessMapTransform * vec3( THICKNESSMAP_UV, 1 ) ).xy;
#endif`,worldpos_vertex:`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,background_vert:`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,background_frag:`uniform sampler2D t2D;
uniform float backgroundIntensity;
varying vec2 vUv;
void main() {
	vec4 texColor = texture2D( t2D, vUv );
	#ifdef DECODE_VIDEO_TEXTURE
		texColor = vec4( mix( pow( texColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), texColor.rgb * 0.0773993808, vec3( lessThanEqual( texColor.rgb, vec3( 0.04045 ) ) ) ), texColor.w );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,backgroundCube_vert:`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,backgroundCube_frag:`uniform float backgroundBlurriness;
uniform float backgroundIntensity;
uniform mat3 backgroundRotation;
varying vec3 vWorldDirection;
#include <envmap_common_pars_fragment>
void main() {
	#ifdef ENVMAP_TYPE_PMREM
		vec4 texColor = textureLod( envMap, backgroundRotation * vWorldDirection, roughnessToMip( backgroundBlurriness ) );
	#else
		vec4 texColor = textureCube( envMap, backgroundRotation * vWorldDirection );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,cube_vert:`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,cube_frag:`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,depth_vert:`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
varying vec2 vHighPrecisionZW;
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vHighPrecisionZW = gl_Position.zw;
}`,depth_frag:`#if DEPTH_PACKING == 3200
	uniform float opacity;
#endif
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
varying vec2 vHighPrecisionZW;
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#if DEPTH_PACKING == 3200
		diffuseColor.a = opacity;
	#endif
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <logdepthbuf_fragment>
	#ifdef USE_REVERSED_DEPTH_BUFFER
		float fragCoordZ = vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ];
	#else
		float fragCoordZ = 0.5 * vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ] + 0.5;
	#endif
	#if DEPTH_PACKING == 3200
		gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );
	#elif DEPTH_PACKING == 3201
		gl_FragColor = packDepthToRGBA( fragCoordZ );
	#elif DEPTH_PACKING == 3202
		gl_FragColor = vec4( packDepthToRGB( fragCoordZ ), 1.0 );
	#elif DEPTH_PACKING == 3203
		gl_FragColor = vec4( packDepthToRG( fragCoordZ ), 0.0, 1.0 );
	#endif
}`,distance_vert:`#define DISTANCE
varying vec3 vWorldPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <worldpos_vertex>
	#include <clipping_planes_vertex>
	vWorldPosition = worldPosition.xyz;
}`,distance_frag:`#define DISTANCE
uniform vec3 referencePosition;
uniform float nearDistance;
uniform float farDistance;
varying vec3 vWorldPosition;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	float dist = length( vWorldPosition - referencePosition );
	dist = ( dist - nearDistance ) / ( farDistance - nearDistance );
	dist = saturate( dist );
	gl_FragColor = vec4( dist, 0.0, 0.0, 1.0 );
}`,equirect_vert:`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,equirect_frag:`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,linedashed_vert:`uniform float scale;
attribute float lineDistance;
varying float vLineDistance;
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	vLineDistance = scale * lineDistance;
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,linedashed_frag:`uniform vec3 diffuse;
uniform float opacity;
uniform float dashSize;
uniform float totalSize;
varying float vLineDistance;
#include <common>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	if ( mod( vLineDistance, totalSize ) > dashSize ) {
		discard;
	}
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,meshbasic_vert:`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinbase_vertex>
		#include <skinnormal_vertex>
		#include <defaultnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <fog_vertex>
}`,meshbasic_frag:`uniform vec3 diffuse;
uniform float opacity;
#ifndef FLAT_SHADED
	varying vec3 vNormal;
#endif
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		reflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;
	#else
		reflectedLight.indirectDiffuse += vec3( 1.0 );
	#endif
	#include <aomap_fragment>
	reflectedLight.indirectDiffuse *= diffuseColor.rgb;
	vec3 outgoingLight = reflectedLight.indirectDiffuse;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,meshlambert_vert:`#define LAMBERT
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,meshlambert_frag:`#define LAMBERT
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_lambert_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_lambert_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,meshmatcap_vert:`#define MATCAP
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <displacementmap_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
	vViewPosition = - mvPosition.xyz;
}`,meshmatcap_frag:`#define MATCAP
uniform vec3 diffuse;
uniform float opacity;
uniform sampler2D matcap;
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	vec3 viewDir = normalize( vViewPosition );
	vec3 x = normalize( vec3( viewDir.z, 0.0, - viewDir.x ) );
	vec3 y = cross( viewDir, x );
	vec2 uv = vec2( dot( x, normal ), dot( y, normal ) ) * 0.495 + 0.5;
	#ifdef USE_MATCAP
		vec4 matcapColor = texture2D( matcap, uv );
	#else
		vec4 matcapColor = vec4( vec3( mix( 0.2, 0.8, uv.y ) ), 1.0 );
	#endif
	vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,meshnormal_vert:`#define NORMAL
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	vViewPosition = - mvPosition.xyz;
#endif
}`,meshnormal_frag:`#define NORMAL
uniform float opacity;
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <uv_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 0.0, 0.0, 0.0, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	gl_FragColor = vec4( normalize( normal ) * 0.5 + 0.5, diffuseColor.a );
	#ifdef OPAQUE
		gl_FragColor.a = 1.0;
	#endif
}`,meshphong_vert:`#define PHONG
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,meshphong_frag:`#define PHONG
uniform vec3 diffuse;
uniform vec3 emissive;
uniform vec3 specular;
uniform float shininess;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_phong_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_phong_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,meshphysical_vert:`#define STANDARD
varying vec3 vViewPosition;
#ifdef USE_TRANSMISSION
	varying vec3 vWorldPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
#ifdef USE_TRANSMISSION
	vWorldPosition = worldPosition.xyz;
#endif
}`,meshphysical_frag:`#define STANDARD
#ifdef PHYSICAL
	#define IOR
	#define USE_SPECULAR
#endif
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float roughness;
uniform float metalness;
uniform float opacity;
#ifdef IOR
	uniform float ior;
#endif
#ifdef USE_SPECULAR
	uniform float specularIntensity;
	uniform vec3 specularColor;
	#ifdef USE_SPECULAR_COLORMAP
		uniform sampler2D specularColorMap;
	#endif
	#ifdef USE_SPECULAR_INTENSITYMAP
		uniform sampler2D specularIntensityMap;
	#endif
#endif
#ifdef USE_CLEARCOAT
	uniform float clearcoat;
	uniform float clearcoatRoughness;
#endif
#ifdef USE_DIFFUSE_ROUGHNESS
	uniform float diffuseRoughness;
	#ifdef USE_DIFFUSE_ROUGHNESSMAP
		uniform sampler2D diffuseRoughnessMap;
	#endif
#endif
#ifdef USE_DISPERSION
	uniform float dispersion;
#endif
#ifdef USE_RETROREFLECTION
	uniform float retroreflectivity;
#endif
#ifdef USE_IRIDESCENCE
	uniform float iridescence;
	uniform float iridescenceIOR;
	uniform float iridescenceThicknessMinimum;
	uniform float iridescenceThicknessMaximum;
#endif
#ifdef USE_SHEEN
	uniform vec3 sheenColor;
	uniform float sheenRoughness;
	#ifdef USE_SHEEN_COLORMAP
		uniform sampler2D sheenColorMap;
	#endif
	#ifdef USE_SHEEN_ROUGHNESSMAP
		uniform sampler2D sheenRoughnessMap;
	#endif
#endif
#ifdef USE_ANISOTROPY
	uniform vec2 anisotropyVector;
	#ifdef USE_ANISOTROPYMAP
		uniform sampler2D anisotropyMap;
	#endif
#endif
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <iridescence_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_physical_pars_fragment>
#include <transmission_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <clearcoat_pars_fragment>
#include <iridescence_pars_fragment>
#include <roughnessmap_pars_fragment>
#include <metalnessmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <roughnessmap_fragment>
	#include <metalnessmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <clearcoat_normal_fragment_begin>
	#include <clearcoat_normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_physical_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
	vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
	#include <transmission_fragment>
	vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
	#ifdef USE_SHEEN
 
		outgoingLight = outgoingLight + sheenSpecularDirect + sheenSpecularIndirect;
 
 	#endif
	#ifdef USE_CLEARCOAT
		float dotNVcc = saturate( dot( geometryClearcoatNormal, geometryViewDir ) );
		vec3 Fcc = F_Schlick( material.clearcoatF0, material.clearcoatF90, dotNVcc );
		outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc ) + ( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;
	#endif
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,meshtoon_vert:`#define TOON
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,meshtoon_frag:`#define TOON
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <gradientmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_toon_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_toon_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,points_vert:`uniform float size;
uniform float scale;
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
#ifdef USE_POINTS_UV
	varying vec2 vUv;
	uniform mat3 uvTransform;
#endif
void main() {
	#ifdef USE_POINTS_UV
		vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	#endif
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	gl_PointSize = size;
	#ifdef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) gl_PointSize *= ( scale / - mvPosition.z );
	#endif
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <fog_vertex>
}`,points_frag:`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <color_pars_fragment>
#include <map_particle_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_particle_fragment>
	#include <color_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,shadow_vert:`#include <common>
#include <batching_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <shadowmap_pars_vertex>
void main() {
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,shadow_frag:`uniform vec3 color;
uniform float opacity;
#include <common>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <logdepthbuf_pars_fragment>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
void main() {
	#include <logdepthbuf_fragment>
	gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,sprite_vert:`uniform float rotation;
uniform vec2 center;
#include <common>
#include <uv_pars_vertex>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	vec4 mvPosition = modelViewMatrix[ 3 ];
	vec2 scale = vec2( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ) );
	#ifndef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) scale *= - mvPosition.z;
	#endif
	vec2 alignedPosition = ( position.xy - ( center - vec2( 0.5 ) ) ) * scale;
	vec2 rotatedPosition;
	rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
	rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
	mvPosition.xy += rotatedPosition;
	gl_Position = projectionMatrix * mvPosition;
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,sprite_frag:`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`},q={common:{diffuse:{value:new G(0xffffff)},opacity:{value:1},map:{value:null},mapTransform:{value:new f},alphaMap:{value:null},alphaMapTransform:{value:new f},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new f}},envmap:{envMap:{value:null},envMapRotation:{value:new f},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98},dfgLUT:{value:null}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new f}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new f}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new f},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new f},normalScale:{value:new w(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new f},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new f}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new f}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new f}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new G(0xffffff)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},sunLights:{value:[],properties:{direction:{},color:{}}},sunLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},sunShadowMatrix:{value:[]},sunShadowCascade:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null},probesSH:{value:[]},probesMin:{value:[]},probesMax:{value:[]},probesResolution:{value:[]}},points:{diffuse:{value:new G(0xffffff)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new f},alphaTest:{value:0},uvTransform:{value:new f}},sprite:{diffuse:{value:new G(0xffffff)},opacity:{value:1},center:{value:new w(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new f},alphaMap:{value:null},alphaMapTransform:{value:new f},alphaTest:{value:0}}},ur={basic:{uniforms:x([q.common,q.specularmap,q.envmap,q.aomap,q.lightmap,q.fog]),vertexShader:K.meshbasic_vert,fragmentShader:K.meshbasic_frag},lambert:{uniforms:x([q.common,q.specularmap,q.envmap,q.aomap,q.lightmap,q.emissivemap,q.bumpmap,q.normalmap,q.displacementmap,q.fog,q.lights,{emissive:{value:new G(0)},envMapIntensity:{value:1}}]),vertexShader:K.meshlambert_vert,fragmentShader:K.meshlambert_frag},phong:{uniforms:x([q.common,q.specularmap,q.envmap,q.aomap,q.lightmap,q.emissivemap,q.bumpmap,q.normalmap,q.displacementmap,q.fog,q.lights,{emissive:{value:new G(0)},specular:{value:new G(1118481)},shininess:{value:30},envMapIntensity:{value:1}}]),vertexShader:K.meshphong_vert,fragmentShader:K.meshphong_frag},standard:{uniforms:x([q.common,q.envmap,q.aomap,q.lightmap,q.emissivemap,q.bumpmap,q.normalmap,q.displacementmap,q.roughnessmap,q.metalnessmap,q.fog,q.lights,{emissive:{value:new G(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:K.meshphysical_vert,fragmentShader:K.meshphysical_frag},toon:{uniforms:x([q.common,q.aomap,q.lightmap,q.emissivemap,q.bumpmap,q.normalmap,q.displacementmap,q.gradientmap,q.fog,q.lights,{emissive:{value:new G(0)}}]),vertexShader:K.meshtoon_vert,fragmentShader:K.meshtoon_frag},matcap:{uniforms:x([q.common,q.bumpmap,q.normalmap,q.displacementmap,q.fog,{matcap:{value:null}}]),vertexShader:K.meshmatcap_vert,fragmentShader:K.meshmatcap_frag},points:{uniforms:x([q.points,q.fog]),vertexShader:K.points_vert,fragmentShader:K.points_frag},dashed:{uniforms:x([q.common,q.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:K.linedashed_vert,fragmentShader:K.linedashed_frag},depth:{uniforms:x([q.common,q.displacementmap]),vertexShader:K.depth_vert,fragmentShader:K.depth_frag},normal:{uniforms:x([q.common,q.bumpmap,q.normalmap,q.displacementmap,{opacity:{value:1}}]),vertexShader:K.meshnormal_vert,fragmentShader:K.meshnormal_frag},sprite:{uniforms:x([q.sprite,q.fog]),vertexShader:K.sprite_vert,fragmentShader:K.sprite_frag},background:{uniforms:{uvTransform:{value:new f},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:K.background_vert,fragmentShader:K.background_frag},backgroundCube:{uniforms:{envMap:{value:null},backgroundBlurriness:{value:0},backgroundIntensity:{value:1},backgroundRotation:{value:new f}},vertexShader:K.backgroundCube_vert,fragmentShader:K.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:K.cube_vert,fragmentShader:K.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:K.equirect_vert,fragmentShader:K.equirect_frag},distance:{uniforms:x([q.common,q.displacementmap,{referencePosition:{value:new T},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:K.distance_vert,fragmentShader:K.distance_frag},shadow:{uniforms:x([q.lights,q.fog,{color:{value:new G(0)},opacity:{value:1}}]),vertexShader:K.shadow_vert,fragmentShader:K.shadow_frag}};ur.physical={uniforms:x([ur.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new f},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new f},clearcoatNormalScale:{value:new w(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new f},diffuseRoughness:{value:0},diffuseRoughnessMap:{value:null},diffuseRoughnessMapTransform:{value:new f},dispersion:{value:0},retroreflectivity:{value:0},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new f},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new f},sheen:{value:0},sheenColor:{value:new G(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new f},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new f},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new f},transmissionSamplerSize:{value:new w},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new f},attenuationDistance:{value:0},attenuationColor:{value:new G(0)},specularColor:{value:new G(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new f},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new f},anisotropyVector:{value:new w},anisotropyMap:{value:null},anisotropyMapTransform:{value:new f}}]),vertexShader:K.meshphysical_vert,fragmentShader:K.meshphysical_frag};var dr={r:0,b:0,g:0},fr=new S,pr=new f;pr.set(-1,0,0,0,1,0,0,0,1);function mr(e,t,n,r,i,a){let o=new G(0),s=i===!0?0:1,c,l,u=null,d=0,f=null;function p(e){let n=e.isScene===!0?e.background:null;if(n&&n.isTexture){let r=e.backgroundBlurriness>0;n=t.get(n,r)}return n}function m(t,r){t.getRGB(dr,re(e)),n.buffers.color.setClear(dr.r,dr.g,dr.b,r,a)}return{getClearColor:function(){return o},setClearColor:function(e,t=1){o.set(e),s=t,m(o,s)},getClearAlpha:function(){return s},setClearAlpha:function(e){s=e,m(o,s)},render:function(t){let r=!1,i=p(t);i===null?m(o,s):i&&i.isColor&&(m(i,1),r=!0);let c=e.xr.getEnvironmentBlendMode();c===`additive`?n.buffers.color.setClear(0,0,0,1,a):c===`alpha-blend`&&n.buffers.color.setClear(0,0,0,0,a),(e.autoClear||r)&&(n.buffers.depth.setTest(!0),n.buffers.depth.setMask(!0),n.buffers.color.setMask(!0),e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil))},addToRenderList:function(t,n){let i=p(n);i&&i.isCubeTexture?(l===void 0&&(l=new ln(new sn(1,1,1),new ge({name:`BackgroundCubeMaterial`,uniforms:A(ur.backgroundCube.uniforms),vertexShader:ur.backgroundCube.vertexShader,fragmentShader:ur.backgroundCube.fragmentShader,side:1,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),l.geometry.deleteAttribute(`normal`),l.geometry.deleteAttribute(`uv`),l.onBeforeRender=function(e,t,n){this.matrixWorld.copyPosition(n.matrixWorld)},Object.defineProperty(l.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),r.update(l)),l.material.uniforms.envMap.value=i,l.material.uniforms.backgroundBlurriness.value=n.backgroundBlurriness,l.material.uniforms.backgroundIntensity.value=n.backgroundIntensity,l.material.uniforms.backgroundRotation.value.setFromMatrix4(fr.makeRotationFromEuler(n.backgroundRotation)).transpose(),i.isRenderTargetTexture===!1&&l.material.uniforms.backgroundRotation.value.premultiply(pr),l.material.toneMapped=B.getTransfer(i.colorSpace)!==an,(u!==i||d!==i.version||f!==e.toneMapping)&&(l.material.needsUpdate=!0,u=i,d=i.version,f=e.toneMapping),l.layers.enableAll(),t.unshift(l,l.geometry,l.material,0,0,null)):i&&i.isTexture&&(c===void 0&&(c=new ln(new he(2,2),new ge({name:`BackgroundMaterial`,uniforms:A(ur.background.uniforms),vertexShader:ur.background.vertexShader,fragmentShader:ur.background.fragmentShader,side:0,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),c.geometry.deleteAttribute(`normal`),Object.defineProperty(c.material,"map",{get:function(){return this.uniforms.t2D.value}}),r.update(c)),c.material.uniforms.t2D.value=i,c.material.uniforms.backgroundIntensity.value=n.backgroundIntensity,c.material.toneMapped=B.getTransfer(i.colorSpace)!==an,i.matrixAutoUpdate===!0&&i.updateMatrix(),c.material.uniforms.uvTransform.value.copy(i.matrix),(u!==i||d!==i.version||f!==e.toneMapping)&&(c.material.needsUpdate=!0,u=i,d=i.version,f=e.toneMapping),c.layers.enableAll(),t.unshift(c,c.geometry,c.material,0,0,null))},dispose:function(){l!==void 0&&(l.geometry.dispose(),l.material.dispose(),l=void 0),c!==void 0&&(c.geometry.dispose(),c.material.dispose(),c=void 0)}}}function hr(e,t){let n=e.getParameter(e.MAX_VERTEX_ATTRIBS),r={},i=u(null),a=i,o=!1;function s(t){return e.bindVertexArray(t)}function c(t){return e.deleteVertexArray(t)}function l(t,n,i,a){let o=a.wireframe===!0,s=r[n.id];s===void 0&&(s={},r[n.id]=s);let c=t.isInstancedMesh===!0?t.id:0,l=s[c];l===void 0&&(l={},s[c]=l);let d=l[i.id];d===void 0&&(d={},l[i.id]=d);let f=d[o];return f===void 0&&(f=u(e.createVertexArray()),d[o]=f),f}function u(e){let t=[],r=[],i=[];for(let e=0;e<n;e++)t[e]=0,r[e]=0,i[e]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:t,enabledAttributes:r,attributeDivisors:i,object:e,attributes:{},index:null}}function d(e,t,n,r){let i=a.attributes,o=t.attributes,s=0,c=n.getAttributes();for(let t in c)if(c[t].location>=0){let n=i[t],r=o[t];if(r===void 0&&(t===`instanceMatrix`&&e.instanceMatrix&&(r=e.instanceMatrix),t===`instanceColor`&&e.instanceColor&&(r=e.instanceColor)),n===void 0||n.attribute!==r||r&&n.data!==r.data)return!0;s++}return a.attributesNum!==s||a.index!==r}function f(e,t,n,r){let i={},o=t.attributes,s=0,c=n.getAttributes();for(let t in c)if(c[t].location>=0){let n=o[t];n===void 0&&(t===`instanceMatrix`&&e.instanceMatrix&&(n=e.instanceMatrix),t===`instanceColor`&&e.instanceColor&&(n=e.instanceColor));let r={};r.attribute=n,n&&n.data&&(r.data=n.data),i[t]=r,s++}a.attributes=i,a.attributesNum=s,a.index=r}function p(){let e=a.newAttributes;for(let t=0,n=e.length;t<n;t++)e[t]=0}function m(e){h(e,0)}function h(t,n){let r=a.newAttributes,i=a.enabledAttributes,o=a.attributeDivisors;r[t]=1,i[t]===0&&(e.enableVertexAttribArray(t),i[t]=1),o[t]!==n&&(e.vertexAttribDivisor(t,n),o[t]=n)}function g(){let t=a.newAttributes,n=a.enabledAttributes;for(let r=0,i=n.length;r<i;r++)n[r]!==t[r]&&(e.disableVertexAttribArray(r),n[r]=0)}function _(t,n,r,i,a,o,s){s===!0?e.vertexAttribIPointer(t,n,r,a,o):e.vertexAttribPointer(t,n,r,i,a,o)}function v(n,r,i,a){p();let o=a.attributes,s=i.getAttributes(),c=r.defaultAttributeValues;for(let r in s){let i=s[r];if(i.location>=0){let s=o[r];if(s===void 0&&(r===`instanceMatrix`&&n.instanceMatrix&&(s=n.instanceMatrix),r===`instanceColor`&&n.instanceColor&&(s=n.instanceColor)),s!==void 0){let r=s.normalized,o=s.itemSize,c=t.get(s);if(c===void 0)continue;let l=c.buffer,u=c.type,d=c.bytesPerElement,f=u===e.INT||u===e.UNSIGNED_INT||s.gpuType===1013;if(s.isInterleavedBufferAttribute){let t=s.data,c=t.isInterleavedBuffer===!0?t.stride:t.itemSize,p=s.offset;if(t.isInstancedInterleavedBuffer||t.isInstancedBufferAttribute){for(let e=0;e<i.locationSize;e++)h(i.location+e,t.meshPerAttribute);n.isInstancedMesh!==!0&&a._maxInstanceCount===void 0&&(a._maxInstanceCount=t.meshPerAttribute*t.count)}else for(let e=0;e<i.locationSize;e++)m(i.location+e);e.bindBuffer(e.ARRAY_BUFFER,l);for(let e=0;e<i.locationSize;e++)_(i.location+e,o/i.locationSize,u,r,c*d,(p+o/i.locationSize*e)*d,f)}else{if(s.isInstancedBufferAttribute){for(let e=0;e<i.locationSize;e++)h(i.location+e,s.meshPerAttribute);n.isInstancedMesh!==!0&&a._maxInstanceCount===void 0&&(a._maxInstanceCount=s.meshPerAttribute*s.count)}else for(let e=0;e<i.locationSize;e++)m(i.location+e);e.bindBuffer(e.ARRAY_BUFFER,l);for(let e=0;e<i.locationSize;e++)_(i.location+e,o/i.locationSize,u,r,o*d,o/i.locationSize*e*d,f)}}else if(c!==void 0){let t=c[r];if(t!==void 0)switch(t.length){case 2:e.vertexAttrib2fv(i.location,t);break;case 3:e.vertexAttrib3fv(i.location,t);break;case 4:e.vertexAttrib4fv(i.location,t);break;default:e.vertexAttrib1fv(i.location,t)}}}}g()}function y(){b(),o=!0,a!==i&&(a=i,s(a.object))}function b(){i.geometry=null,i.program=null,i.wireframe=!1}return{setup:function(n,r,i,c,u){let p=!1,m=l(n,c,i,r);a!==m&&(a=m,s(a.object)),(p=d(n,c,i,u))&&f(n,c,i,u),u!==null&&t.update(u,e.ELEMENT_ARRAY_BUFFER),(p||o)&&(o=!1,v(n,r,i,c),u!==null&&e.bindBuffer(e.ELEMENT_ARRAY_BUFFER,t.get(u).buffer))},reset:y,resetDefaultState:b,dispose:function(){y();for(let e in r){let t=r[e];for(let e in t){let n=t[e];for(let e in n){let t=n[e];for(let e in t)c(t[e].object),delete t[e];delete n[e]}}delete r[e]}},releaseStatesOfGeometry:function(e){if(r[e.id]===void 0)return;let t=r[e.id];for(let e in t){let n=t[e];for(let e in n){let t=n[e];for(let e in t)c(t[e].object),delete t[e];delete n[e]}}delete r[e.id]},releaseStatesOfObject:function(e){for(let t in r){let n=r[t],i=e.isInstancedMesh===!0?e.id:0,a=n[i];if(a!==void 0){for(let e in a){let t=a[e];for(let e in t)c(t[e].object),delete t[e];delete a[e]}delete n[i],Object.keys(n).length===0&&delete r[t]}}},releaseStatesOfProgram:function(e){for(let t in r){let n=r[t];for(let t in n){let r=n[t];if(r[e.id]===void 0)continue;let i=r[e.id];for(let e in i)c(i[e].object),delete i[e];delete r[e.id]}}},initAttributes:p,enableAttribute:m,disableUnusedAttributes:g}}function gr(e,t,n){let r;this.setMode=function(e){r=e},this.render=function(t,i){e.drawArrays(r,t,i),n.update(i,r,1)},this.renderInstances=function(t,i,a){a!==0&&(e.drawArraysInstanced(r,t,i,a),n.update(i,r,a))},this.renderMultiDraw=function(e,i,a){if(a===0)return;t.get(`WEBGL_multi_draw`).multiDrawArraysWEBGL(r,e,0,i,0,a);let o=0;for(let e=0;e<a;e++)o+=i[e];n.update(o,r,1)}}function _r(e,t,n,r){let i;function a(t){if(t===`highp`){if(e.getShaderPrecisionFormat(e.VERTEX_SHADER,e.HIGH_FLOAT).precision>0&&e.getShaderPrecisionFormat(e.FRAGMENT_SHADER,e.HIGH_FLOAT).precision>0)return`highp`;t=`mediump`}return t===`mediump`&&e.getShaderPrecisionFormat(e.VERTEX_SHADER,e.MEDIUM_FLOAT).precision>0&&e.getShaderPrecisionFormat(e.FRAGMENT_SHADER,e.MEDIUM_FLOAT).precision>0?`mediump`:`lowp`}let o=n.precision===void 0?`highp`:n.precision,s=a(o);s!==o&&(y(`WebGLRenderer:`,o,`not supported, using`,s,`instead.`),o=s);let c=n.reversedDepthBuffer===!0&&t.has(`EXT_clip_control`),l=n.logarithmicDepthBuffer===!0&&c===!1;n.reversedDepthBuffer===!0&&c===!1&&y(`WebGLRenderer: Unable to use reversed depth buffer due to missing EXT_clip_control extension. Fallback to default depth buffer.`),n.logarithmicDepthBuffer===!0&&c===!0&&y(`WebGLRenderer: Logarithmic depth buffer is ignored when reversed depth buffer is enabled.`);let u=e.getParameter(e.MAX_TEXTURE_IMAGE_UNITS),d=e.getParameter(e.MAX_VERTEX_TEXTURE_IMAGE_UNITS),f=e.getParameter(e.MAX_TEXTURE_SIZE),p=e.getParameter(e.MAX_CUBE_MAP_TEXTURE_SIZE),m=e.getParameter(e.MAX_VERTEX_ATTRIBS),h=e.getParameter(e.MAX_VERTEX_UNIFORM_VECTORS),g=e.getParameter(e.MAX_VARYING_VECTORS),_=e.getParameter(e.MAX_FRAGMENT_UNIFORM_VECTORS),v=e.getParameter(e.MAX_SAMPLES),b=e.getParameter(e.SAMPLES);return{isWebGL2:!0,getMaxAnisotropy:function(){if(i!==void 0)return i;if(t.has(`EXT_texture_filter_anisotropic`)===!0){let n=t.get(`EXT_texture_filter_anisotropic`);i=e.getParameter(n.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else i=0;return i},getMaxPrecision:a,textureFormatReadable:function(t){return t===1023||r.convert(t)===e.getParameter(e.IMPLEMENTATION_COLOR_READ_FORMAT)},textureTypeReadable:function(n){let i=n===1016&&(t.has(`EXT_color_buffer_half_float`)||t.has(`EXT_color_buffer_float`));return!(n!==1009&&n!==1015&&!i&&r.convert(n)!==e.getParameter(e.IMPLEMENTATION_COLOR_READ_TYPE))},precision:o,logarithmicDepthBuffer:l,reversedDepthBuffer:c,maxTextures:u,maxVertexTextures:d,maxTextureSize:f,maxCubemapSize:p,maxAttributes:m,maxVertexUniforms:h,maxVaryings:g,maxFragmentUniforms:_,maxSamples:v,samples:b}}function ei(e){let t=this,n=null,r=0,i=!1,a=!1,o=new fn,s=new f,c={value:null,needsUpdate:!1};this.uniform=c,this.numPlanes=0,this.numIntersection=0,this.init=function(e,t){let n=e.length!==0||t||r!==0||i;return i=t,r=e.length,n},this.beginShadows=function(){a=!0,l(null)},this.endShadows=function(){a=!1},this.setGlobalState=function(e,t){n=l(e,t,0)},this.setState=function(o,s,u){let d=o.clippingPlanes,f=o.clipIntersection,p=o.clipShadows,m=e.get(o);if(!i||d===null||d.length===0||a&&!p)a?l(null):(c.value!==n&&(c.value=n,c.needsUpdate=r>0),t.numPlanes=r,t.numIntersection=0);else{let e=a?0:r,t=e*4,i=m.clippingState||null;c.value=i,i=l(d,s,t,u);for(let e=0;e!==t;++e)i[e]=n[e];m.clippingState=i,this.numIntersection=f?this.numPlanes:0,this.numPlanes+=e}};function l(e,n,r,i){let a=e===null?0:e.length,l=null;if(a!==0){if(l=c.value,i!==!0||l===null){let t=r+a*4,i=n.matrixWorldInverse;s.getNormalMatrix(i),(l===null||l.length<t)&&(l=new Float32Array(t));for(let t=0,n=r;t!==a;++t,n+=4)o.copy(e[t]).applyMatrix4(i,s),o.normal.toArray(l,n),l[n+3]=o.constant}c.value=l,c.needsUpdate=!0}return t.numPlanes=a,t.numIntersection=0,l}}var ti=class extends h{constructor(e=1,t={}){super(e,e,t),this.isWebGLCubeRenderTarget=!0;let n={width:e,height:e,depth:1},r=[n,n,n,n,n,n];this.texture=new H(r),this._setTextureOptions(t),this.texture.isRenderTargetTexture=!0}fromEquirectangularTexture(e,t){this.texture.type=t.type,this.texture.colorSpace=t.colorSpace,this.texture.generateMipmaps=t.generateMipmaps,this.texture.minFilter=t.minFilter,this.texture.magFilter=t.magFilter;let n={uniforms:{tEquirect:{value:null}},vertexShader:`

				varying vec3 vWorldDirection;

				vec3 transformDirection( in vec3 dir, in mat4 matrix ) {

					return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );

				}

				void main() {

					vWorldDirection = transformDirection( position, modelMatrix );

					#include <begin_vertex>
					#include <project_vertex>

				}
			`,fragmentShader:`

				uniform sampler2D tEquirect;

				varying vec3 vWorldDirection;

				#include <common>

				void main() {

					vec3 direction = normalize( vWorldDirection );

					vec2 sampleUV = equirectUv( direction );

					gl_FragColor = texture2D( tEquirect, sampleUV );

				}
			`},r=new sn(5,5,5),i=new ge({name:`CubemapFromEquirect`,uniforms:A(n.uniforms),vertexShader:n.vertexShader,fragmentShader:n.fragmentShader,side:1,blending:0});i.uniforms.tEquirect.value=t;let a=new ln(r,i),o=t.minFilter;return t.minFilter===1008&&(t.minFilter=j),new mt(1,10,this).update(e,a),t.minFilter=o,a.geometry.dispose(),a.material.dispose(),this}clear(e,t=!0,n=!0,r=!0){let i=e.getRenderTarget();for(let i=0;i<6;i++)e.setRenderTarget(this,i),e.clear(t,n,r);e.setRenderTarget(i)}},ni=256,ri=3,ii=20,ai=256,oi=16,si=3,ci=new T,li=new G,ui=class e{constructor(e){this._renderer=e,this._cubeSize=0,this._sourceTarget=null,this._cubeCamera=new mt(1,10,null),this._boxMesh=new ln(new sn(5,5,5),null),this._cubemapMaterial=null,this._equirectMaterial=null,this._blurMaterial=null,this._ggxMaterial=null,this._integrationMaterial=null}fromScene(e,t=0,n=.1,r=100,i={}){let{size:a=256,position:o=ci}=i,s=this._renderer;this._setSize(a);let c=this._allocateTarget(),l=this._getSourceTarget(!0);t>0&&(l.texture.mipmapsAutoUpdate=!1);let u=s.autoClear,d=s.autoClearColor,f=s.autoClearDepth,p=s.autoClearStencil,m=e.background;s.autoClear=!0,s.autoClearColor=!0,s.autoClearDepth=!0,s.autoClearStencil=!0,m===null&&(e.background=s.getClearColor(li));let h=new mt(n,r,l);return h.position.copy(o),h.update(s,e),s.autoClear=u,s.autoClearColor=d,s.autoClearDepth=f,s.autoClearStencil=p,e.background=m,t>0&&(l.texture.mipmapsAutoUpdate=!0,this._blur(c,t)),this._applyPMREM(c),c}fromEquirectangular(e,t=null){return this._fromTexture(e,t)}fromCubemap(e,t=null){return this._fromTexture(e,t)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=_i(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=gi(),this._compileMaterial(this._equirectMaterial))}dispose(){this._sourceTarget!==null&&this._sourceTarget.dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose(),this._blurMaterial!==null&&this._blurMaterial.dispose(),this._ggxMaterial!==null&&this._ggxMaterial.dispose(),this._integrationMaterial!==null&&this._integrationMaterial.dispose(),this._boxMesh.geometry.dispose()}static lodToRoughness(e,t){return t>0?1-Math.sqrt(1-e/t):0}_setSize(e){this._cubeSize=Math.max(ni,p(e))}_fromTexture(e,t){e.mapping===301||e.mapping===302?this._setSize(e.image.length===0?ni:e.image[0].width||e.image[0].image.width):this._setSize(e.image.width/4);let n=t||this._allocateTarget();return this._textureToCubemap(e),this._applyPMREM(n),n}_allocateTarget(){let e=this._cubeSize,t=di(e,!1,!1),n=Math.log2(e)-ri;for(let r=0;r<=n;r++)t.texture.mipmaps.push({width:e>>r,height:e>>r});return t.texture.name=`PMREM`,t.texture.isPMREMTexture=!0,t}_getSourceTarget(e=!1){let t=this._cubeSize,n=this._sourceTarget;return(n===null||n.width!==t||e&&n.depthBuffer===!1)&&(n!==null&&n.dispose(),this._sourceTarget=di(t,!0,e)),this._sourceTarget}_compileMaterial(e){this._boxMesh.material=e,this._renderer.compile(this._boxMesh,this._cubeCamera.children[0])}_renderCube(e,t,n){let r=this._boxMesh,i=this._cubeCamera;r.material=n,i.renderTarget=e,i.activeMipmapLevel=t;let a=e.width>>t;e.viewport.set(0,0,a,a),i.update(this._renderer,r),e.viewport.set(0,0,e.width,e.height)}_textureToCubemap(e){let t;e.mapping===301||e.mapping===302?(this._cubemapMaterial===null&&(this._cubemapMaterial=_i()),t=this._cubemapMaterial,t.uniforms.flipEnvMap.value=e.isRenderTargetTexture===!1?-1:1):(this._equirectMaterial===null&&(this._equirectMaterial=gi()),t=this._equirectMaterial),t.uniforms.envMap.value=e,this._renderCube(this._getSourceTarget(),0,t)}_applyPMREM(t){this._ggxMaterial===null&&(this._ggxMaterial=pi(),this._integrationMaterial=mi());let n=this._cubeSize,r=t.texture.mipmaps.length-1,i=this._ggxMaterial.uniforms;i.envMap.value=this._sourceTarget.texture;let a=this._integrationMaterial.uniforms;a.envMap.value=this._sourceTarget.texture,a.sourceLod.value=Math.log2(n/oi);for(let o=0;o<=r;o++){let s=e.lodToRoughness(o,r);if(o>r-si)a.roughness.value=s,this._renderCube(t,o,this._integrationMaterial);else{let e=s>0?Math.log2(n)+.5*Math.log2(6/(ai*s**4))+.5:0;i.roughness.value=s,i.lodBias.value=e,this._renderCube(t,o,this._ggxMaterial)}}}_blur(e,t){this._blurMaterial===null&&(this._blurMaterial=hi());let n=this._blurMaterial,r=n.uniforms,i=this._sourceTarget;r.sigma.value=Math.min(t,Math.PI)/Math.SQRT2,r.envMap.value=i.texture,this._renderCube(e,0,n),r.envMap.value=e.texture,this._renderCube(i,0,n)}};function di(e,t,n){return new ti(e,{minFilter:sr,generateMipmaps:t,type:s,colorSpace:P,depthBuffer:n})}function fi(e,t,n){return new ge({name:e,uniforms:t,vertexShader:K.cube_vert,fragmentShader:n,side:1,blending:0,depthTest:!1,depthWrite:!1})}function pi(){return fi(`PMREMGGXConvolution`,{envMap:{value:null},roughness:{value:0},lodBias:{value:0}},`

		#define GGX_SAMPLES ${ai}u

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float roughness;
		uniform float lodBias;

		#include <common>

		// Van der Corput radical inverse
		float radicalInverse_VdC( uint bits ) {

			bits = ( bits << 16u ) | ( bits >> 16u );
			bits = ( ( bits & 0x55555555u ) << 1u ) | ( ( bits & 0xAAAAAAAAu ) >> 1u );
			bits = ( ( bits & 0x33333333u ) << 2u ) | ( ( bits & 0xCCCCCCCCu ) >> 2u );
			bits = ( ( bits & 0x0F0F0F0Fu ) << 4u ) | ( ( bits & 0xF0F0F0F0u ) >> 4u );
			bits = ( ( bits & 0x00FF00FFu ) << 8u ) | ( ( bits & 0xFF00FF00u ) >> 8u );
			return float( bits ) * 2.3283064365386963e-10; // / 0x100000000

		}

		// Hammersley sequence
		vec2 hammersley( uint i, uint N ) {

			return vec2( float( i ) / float( N ), radicalInverse_VdC( i ) );

		}

		void main() {

			vec3 N = normalize( vWorldDirection );

			// For very low roughness, just sample the environment directly
			if ( roughness < 0.001 ) {

				gl_FragColor = vec4( textureLod( envMap, N, 0.0 ).rgb, 1.0 );
				return;

			}

			float alpha = roughness * roughness;
			float alpha2 = alpha * alpha;

			// Tangent space basis for VNDF sampling
			vec3 up = abs( N.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
			vec3 tangent = normalize( cross( up, N ) );
			vec3 bitangent = cross( N, tangent );

			vec3 prefilteredColor = vec3( 0.0 );
			float totalWeight = 0.0;

			for ( uint i = 0u; i < GGX_SAMPLES; i ++ ) {

				vec2 Xi = hammersley( i, GGX_SAMPLES );

				// With V = N, sample the reflected direction directly.
				float invQ = 1.0 / ( 1.0 - Xi.x + alpha2 * Xi.x );
				float NdotL = ( 1.0 - Xi.x - alpha2 * Xi.x ) * invQ;

				if ( NdotL > 0.0 ) {

					float phi = 2.0 * PI * Xi.y;
					float sinTheta = 2.0 * alpha * sqrt( Xi.x * ( 1.0 - Xi.x ) ) * invQ;
					vec3 L = N * NdotL + ( tangent * cos( phi ) + bitangent * sin( phi ) ) * sinTheta;

					// Match the source mip to the sample's solid angle. The terms
					// independent of the sample are precomputed in lodBias.
					float d = alpha2 * invQ;
					float lod = max( log2( d ) + lodBias, 0.0 );

					// Weight by NdotL for the split-sum approximation
					prefilteredColor += textureLod( envMap, L, lod ).rgb * NdotL;
					totalWeight += NdotL;

				}

			}

			gl_FragColor = vec4( prefilteredColor / totalWeight, 1.0 );

		}
	`)}function mi(){return fi(`PMREMGGXIntegration`,{envMap:{value:null},roughness:{value:0},sourceLod:{value:0},sourceSize:{value:oi}},`

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float roughness;
		uniform float sourceLod;
		uniform int sourceSize;

		void main() {

			vec3 N = normalize( vWorldDirection );

			float alpha = roughness * roughness;
			float alpha2 = alpha * alpha;

			float texelSize = 2.0 / float( sourceSize );

			vec3 prefilteredColor = vec3( 0.0 );
			float totalWeight = 0.0;

			// Pair opposite texels: only the one in N's hemisphere contributes.
			for ( int face = 0; face < 3; face ++ ) {

				for ( int y = 0; y < sourceSize; y ++ ) {

					for ( int x = 0; x < sourceSize; x ++ ) {

						vec2 uv = ( vec2( x, y ) + 0.5 ) * texelSize - 1.0;
						vec3 texelDirection = face == 0 ? vec3( 1.0, uv ) : ( face == 1 ? vec3( uv.x, 1.0, uv.y ) : vec3( uv, 1.0 ) );

						float invDistance = inversesqrt( 1.0 + dot( uv, uv ) );
						float NdotL = dot( N, texelDirection );
						texelDirection *= NdotL < 0.0 ? - 1.0 : 1.0;
						NdotL = abs( NdotL ) * invDistance;

						// With V = N, NdotH squared is ( 1 + NdotL ) / 2. Common factors
						// in the GGX distribution and texel solid angle cancel when normalized.
						float d = 1.0 + alpha2 + ( alpha2 - 1.0 ) * NdotL;
						float weight = NdotL * invDistance * invDistance * invDistance / ( d * d );

						prefilteredColor += textureLod( envMap, texelDirection, sourceLod ).rgb * weight;
						totalWeight += weight;

					}

				}

			}

			gl_FragColor = vec4( prefilteredColor / totalWeight, 1.0 );

		}
	`)}function hi(){return fi(`PMREMSphericalGaussianBlur`,{envMap:{value:null},sigma:{value:0}},`

		#define SAMPLES ${ii}
		#define GOLDEN_ANGLE 2.39996322973

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float sigma;

		#include <common>

		void main() {

			vec3 outputDirection = normalize( vWorldDirection );

			vec3 up = abs( outputDirection.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
			vec3 tangent = normalize( cross( up, outputDirection ) );
			vec3 bitangent = cross( outputDirection, tangent );

			// Truncate the kernel at three standard deviations or at the antipode.
			float thetaMax = min( 3.0 * sigma, PI );
			float truncation = 1.0 - exp( - 0.5 * thetaMax * thetaMax / ( sigma * sigma ) );

			vec3 accumColor = vec3( 0.0 );
			float accumWeight = 0.0;

			for ( int i = 0; i < SAMPLES; i ++ ) {

				// Stratified inverse-CDF sampling of the Gaussian, placed on a golden-angle spiral.
				float stratum = ( float( i ) + 0.5 ) / float( SAMPLES );
				float theta = sigma * sqrt( - 2.0 * log( 1.0 - stratum * truncation ) );
				float phi = float( i ) * GOLDEN_ANGLE;

				vec3 offset = cos( phi ) * tangent + sin( phi ) * bitangent;
				vec3 sampleDirection = cos( theta ) * outputDirection + sin( theta ) * offset;

				// Correct the planar sample density to solid angle.
				float weight = sin( theta ) / theta;

				accumColor += weight * textureLod( envMap, sampleDirection, 0.0 ).rgb;
				accumWeight += weight;

			}

			gl_FragColor = vec4( accumColor / accumWeight, 1.0 );

		}
	`)}function gi(){return fi(`PMREMEquirectangularToCubemap`,{envMap:{value:null}},`

		varying vec3 vWorldDirection;

		uniform sampler2D envMap;

		#include <common>

		void main() {

			// Average four subpixel samples to preserve small, bright features.
			vec3 direction = normalize( vWorldDirection );
			vec3 dx = dFdx( direction ) * 0.25;
			vec3 dy = dFdy( direction ) * 0.25;

			vec3 color = textureLod( envMap, equirectUv( normalize( direction - dx - dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction + dx - dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction - dx + dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction + dx + dy ) ), 0.0 ).rgb;
			gl_FragColor = vec4( color * 0.25, 1.0 );

		}
	`)}function _i(){return fi(`PMREMCubemapToCubemap`,{envMap:{value:null},flipEnvMap:{value:-1}},`

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float flipEnvMap;

		void main() {

			gl_FragColor = vec4( textureCube( envMap, vec3( flipEnvMap * vWorldDirection.x, vWorldDirection.yz ) ).rgb, 1.0 );

		}
	`)}function ea(e){let t=new WeakMap,n=new WeakMap,r=null;function i(n){if(n&&n.isTexture){let r=n.mapping;if(r===303||r===304){if(t.has(n))return o(t.get(n).texture,n.mapping);{let r=n.image;if(r&&r.height>0){let i=new ti(r.height);return i.fromEquirectangularTexture(e,n),t.set(n,i),n.addEventListener(`dispose`,c),o(i.texture,n.mapping)}return null}}}return n}function a(t){if(t&&t.isTexture&&t.isPMREMTexture!==!0){let i=t.mapping,a=i===303||i===304,o=i===301||i===302;if(a||o){let i=n.get(t),c=i===void 0?0:i.texture.pmremVersion;if(t.isRenderTargetTexture&&t.pmremVersion!==c)return r===null&&(r=new ui(e)),i=a?r.fromEquirectangular(t,i):r.fromCubemap(t,i),i.texture.pmremVersion=t.pmremVersion,n.set(t,i),i.texture;if(i!==void 0)return i.texture;{let c=t.image;return a&&c&&c.height>0||o&&c&&s(c)?(r===null&&(r=new ui(e)),i=a?r.fromEquirectangular(t):r.fromCubemap(t),i.texture.pmremVersion=t.pmremVersion,n.set(t,i),t.addEventListener(`dispose`,l),i.texture):null}}}return t}function o(e,t){return t===303?e.mapping=301:t===304&&(e.mapping=302),e}function s(e){let t=0;for(let n=0;n<6;n++)e[n]!==void 0&&t++;return t===6}function c(e){let n=e.target;n.removeEventListener(`dispose`,c);let r=t.get(n);r!==void 0&&(t.delete(n),r.dispose())}function l(e){let t=e.target;t.removeEventListener(`dispose`,l);let r=n.get(t);r!==void 0&&(n.delete(t),r.dispose())}return{get:function(e,t=!1){return e==null?null:t?a(e):i(e)},dispose:function(){t=new WeakMap,n=new WeakMap,r!==null&&(r.dispose(),r=null)}}}function ta(e){let t={};function n(n){if(t[n]!==void 0)return t[n];let r=e.getExtension(n);return t[n]=r,r}return{has:function(e){return n(e)!==null},init:function(){n(`EXT_color_buffer_float`),n(`WEBGL_clip_cull_distance`),n(`OES_texture_float_linear`),n(`EXT_color_buffer_half_float`),n(`WEBGL_multisampled_render_to_texture`),n(`WEBGL_render_shared_exponent`)},get:function(e){let t=n(e);return t===null&&L(`WebGLRenderer: `+e+` extension not supported.`),t}}}function na(e,t,n,r){let i={},a=new WeakMap,o=new FinalizationRegistry(e=>delete i[e]);function s(e){c(e.target)}function c(e){e.index!==null&&t.remove(e.index);for(let n in e.attributes)t.remove(e.attributes[n]);e.removeEventListener(`dispose`,s),delete i[e.id],o.unregister(e);let c=a.get(e);c&&(t.remove(c),a.delete(e)),r.releaseStatesOfGeometry(e),e.isInstancedBufferGeometry===!0&&delete e._maxInstanceCount,n.memory.geometries--}function l(e){let n=e.index,r=e.attributes.position,i=0;if(r===void 0)return;let o=n===null?r.array.length/3-1:n.array.length,s=new(r.count>=65535?rr:fe)(Math.ceil(o/3)*6,1),c=s.array;if(n!==null){let e=n.array;i=n.version;for(let t=0,n=0;t<o;t+=3){let r=e[t+0],i=e[t+1],a=e[t+2];c[n++]=r,c[n++]=i,c[n++]=i,c[n++]=a,c[n++]=a,c[n++]=r}}else{i=r.version;for(let e=0,t=0;e<o;e+=3){let n=e+0,r=e+1,i=e+2;c[t++]=n,c[t++]=r,c[t++]=r,c[t++]=i,c[t++]=i,c[t++]=n}}s.version=i;let l=a.get(e);l&&t.remove(l),a.set(e,s)}return{get:function(e,t){return i[t.id]===void 0&&(t.addEventListener(`dispose`,s),i[t.id]=new WeakRef(t),o.register(t,t.id,t),n.memory.geometries++),t},update:function(n){let r=n.attributes;for(let n in r)t.update(r[n],e.ARRAY_BUFFER)},getWireframeAttribute:function(e){let t=a.get(e);if(t){let n=e.index;n!==null&&t.version<n.version&&l(e)}else l(e);return a.get(e)},dispose:function(){for(let e in i){let t=i[e].deref();t!==void 0&&c(t)}}}}function ra(e,t,n){let r,i,a;this.setMode=function(e){r=e},this.setIndex=function(e){i=e.type,a=e.bytesPerElement},this.render=function(t,o){e.drawElements(r,o,i,t*a),n.update(o,r,1)},this.renderInstances=function(t,o,s){s!==0&&(e.drawElementsInstanced(r,o,i,t*a,s),n.update(o,r,s))},this.renderMultiDraw=function(e,a,o){if(o===0)return;t.get(`WEBGL_multi_draw`).multiDrawElementsWEBGL(r,a,0,i,e,0,o);let s=0;for(let e=0;e<o;e++)s+=a[e];n.update(s,r,1)}}function ia(e){let t={geometries:0,textures:0},n={frame:0,calls:0,triangles:0,points:0,lines:0};return{memory:t,render:n,programs:null,autoReset:!0,reset:function(){n.calls=0,n.triangles=0,n.points=0,n.lines=0},update:function(t,r,i){switch(n.calls++,r){case e.TRIANGLES:n.triangles+=t/3*i;break;case e.LINES:n.lines+=t/2*i;break;case e.LINE_STRIP:n.lines+=i*(t-1);break;case e.LINE_LOOP:n.lines+=i*t;break;case e.POINTS:n.points+=i*t;break;default:N(`WebGLInfo: Unknown draw mode:`,r)}}}}function aa(e,t,n){let r=new WeakMap,i=new O;return{update:function(a,o,s){let c=a.morphTargetInfluences,l=o.morphAttributes.position||o.morphAttributes.normal||o.morphAttributes.color,u=l===void 0?0:l.length,d=r.get(o);if(d===void 0||d.count!==u){d!==void 0&&d.texture.dispose();let e=o.morphAttributes.position!==void 0,n=o.morphAttributes.normal!==void 0,a=o.morphAttributes.color!==void 0,s=o.morphAttributes.position||[],c=o.morphAttributes.normal||[],l=o.morphAttributes.color||[],f=0;e===!0&&(f=1),n===!0&&(f=2),a===!0&&(f=3);let p=o.attributes.position.count*f,m=1;p>t.maxTextureSize&&(m=Math.ceil(p/t.maxTextureSize),p=t.maxTextureSize);let h=new Float32Array(p*m*4*u),g=new _t(h,p,m,u);g.type=ir,g.needsUpdate=!0;let _=f*4;for(let t=0;t<u;t++){let r=s[t],o=c[t],u=l[t],d=p*m*4*t;for(let t=0;t<r.count;t++){let s=t*_;e===!0&&(i.fromBufferAttribute(r,t),h[d+s+0]=i.x,h[d+s+1]=i.y,h[d+s+2]=i.z,h[d+s+3]=0),n===!0&&(i.fromBufferAttribute(o,t),h[d+s+4]=i.x,h[d+s+5]=i.y,h[d+s+6]=i.z,h[d+s+7]=0),a===!0&&(i.fromBufferAttribute(u,t),h[d+s+8]=i.x,h[d+s+9]=i.y,h[d+s+10]=i.z,h[d+s+11]=u.itemSize===4?i.w:1)}}d={count:u,texture:g,size:new w(p,m)},r.set(o,d);function v(){g.dispose(),r.delete(o),o.removeEventListener(`dispose`,v)}o.addEventListener(`dispose`,v)}if(a.isInstancedMesh===!0&&a.morphTexture!==null)s.getUniforms().setValue(e,`morphTexture`,a.morphTexture,n);else{let t=0;for(let e=0;e<c.length;e++)t+=c[e];let n=o.morphTargetsRelative?1:1-t;s.getUniforms().setValue(e,`morphTargetBaseInfluence`,n),s.getUniforms().setValue(e,`morphTargetInfluences`,c)}s.getUniforms().setValue(e,`morphTargetsTexture`,d.texture,n),s.getUniforms().setValue(e,`morphTargetsTextureSize`,d.size)}}}function oa(e,t,n,r,i){let a=new WeakMap;function o(e){let t=e.target;t.removeEventListener(`dispose`,o),r.releaseStatesOfObject(t),n.remove(t.instanceMatrix),t.instanceColor!==null&&n.remove(t.instanceColor)}return{update:function(r){let s=i.render.frame,c=r.geometry,l=t.get(r,c);if(a.get(l)!==s&&(t.update(l),a.set(l,s)),r.isInstancedMesh&&(r.hasEventListener(`dispose`,o)===!1&&r.addEventListener(`dispose`,o),a.get(r)!==s&&(n.update(r.instanceMatrix,e.ARRAY_BUFFER),r.instanceColor!==null&&n.update(r.instanceColor,e.ARRAY_BUFFER),a.set(r,s))),r.isSkinnedMesh){let e=r.skeleton;a.get(e)!==s&&(e.update(),a.set(e,s))}return l},dispose:function(){a=new WeakMap}}}var sa={1:`LINEAR_TONE_MAPPING`,2:`REINHARD_TONE_MAPPING`,3:`CINEON_TONE_MAPPING`,4:`ACES_FILMIC_TONE_MAPPING`,6:`AGX_TONE_MAPPING`,7:`NEUTRAL_TONE_MAPPING`,5:`CUSTOM_TONE_MAPPING`};function ca(e,t,n,r,i,a){let o=new h(t,n,{type:e,depthBuffer:i,stencilBuffer:a,samples:r?4:0,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,resolveDepthBuffer:!1,resolveStencilBuffer:!1}),l=null,u=null,d=null,f=new ie;f.setAttribute(`position`,new pe([-1,3,0,-1,-1,0,3,-1,0],3)),f.setAttribute(`uv`,new pe([0,2,0,0,2,0],2));let p=new F({uniforms:{tDiffuse:{value:null}},vertexShader:`
			precision highp float;

			uniform mat4 modelViewMatrix;
			uniform mat4 projectionMatrix;

			attribute vec3 position;
			attribute vec2 uv;

			varying vec2 vUv;

			void main() {
				vUv = uv;
				gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
			}`,fragmentShader:`
			precision highp float;

			uniform sampler2D tDiffuse;

			varying vec2 vUv;

			#include <tonemapping_pars_fragment>
			#include <colorspace_pars_fragment>

			void main() {
				gl_FragColor = texture2D( tDiffuse, vUv );

				#ifdef LINEAR_TONE_MAPPING
					gl_FragColor.rgb = LinearToneMapping( gl_FragColor.rgb );
				#elif defined( REINHARD_TONE_MAPPING )
					gl_FragColor.rgb = ReinhardToneMapping( gl_FragColor.rgb );
				#elif defined( CINEON_TONE_MAPPING )
					gl_FragColor.rgb = CineonToneMapping( gl_FragColor.rgb );
				#elif defined( ACES_FILMIC_TONE_MAPPING )
					gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );
				#elif defined( AGX_TONE_MAPPING )
					gl_FragColor.rgb = AgXToneMapping( gl_FragColor.rgb );
				#elif defined( NEUTRAL_TONE_MAPPING )
					gl_FragColor.rgb = NeutralToneMapping( gl_FragColor.rgb );
				#elif defined( CUSTOM_TONE_MAPPING )
					gl_FragColor.rgb = CustomToneMapping( gl_FragColor.rgb );
				#endif

				#ifdef SRGB_TRANSFER
					gl_FragColor = sRGBTransferOETF( gl_FragColor );
				#endif
			}`,depthTest:!1,depthWrite:!1}),m=new ln(f,p),g=new le(-1,1,1,-1,0,1),_=null,v=null,y=!1,b,x=null,S=[],C=!1;this.setSize=function(e,t){o.setSize(e,t),l!==null&&l.setSize(e,t),u!==null&&u.setSize(e,t);for(let n=0;n<S.length;n++){let r=S[n];r.setSize&&r.setSize(e,t)}},this.setEffects=function(e){S=e,C=S.length>0&&S[0].isRenderPass===!0;let t=o.width,n=o.height;S.length>0&&l===null&&(l=new h(t,n,{type:s,depthBuffer:!1,stencilBuffer:!1}),u=new h(t,n,{type:s,depthBuffer:!1,stencilBuffer:!1}));let r=i===!0&&S.some(e=>e.needsDepthTexture===!0);r!==(o.depthTexture!==null)&&(r===!0&&d===null&&(d=new W(t,n),a===!0&&(d.format=lt,d.type=c)),o.dispose(),o.depthTexture=r?d:null,o.resolveDepthBuffer=r,o.storeMultisampledDepthBuffer=r);for(let e=0;e<S.length;e++){let i=S[e];i.setSize&&i.setSize(t,n),r&&i.needsDepthTexture===!0&&i.setDepthTexture&&i.setDepthTexture(d)}},this.begin=function(e,t){if(y||e.toneMapping===0&&S.length===0)return!1;if(x=t,t!==null){let e=t.width,n=t.height;(o.width!==e||o.height!==n)&&this.setSize(e,n)}return C===!1&&e.setRenderTarget(o),b=e.toneMapping,e.toneMapping=0,!0},this.hasRenderPass=function(){return C},this.end=function(e,t){e.toneMapping=b,y=!0;let n=o,r=l;for(let i=0;i<S.length;i++){let a=S[i];a.enabled!==!1&&(a.render(e,r,n,t),a.needsSwap!==!1&&(n=r,r=r===l?u:l))}if(_!==e.outputColorSpace||v!==e.toneMapping){_=e.outputColorSpace,v=e.toneMapping,p.defines={},B.getTransfer(_)===`srgb`&&(p.defines.SRGB_TRANSFER=``);let t=sa[v];t&&(p.defines[t]=``),p.needsUpdate=!0}p.uniforms.tDiffuse.value=n.texture,e.setRenderTarget(x),e.render(m,g),x=null,y=!1},this.isCompositing=function(){return y},this.dispose=function(){o.dispose(),l!==null&&l.dispose(),u!==null&&u.dispose(),f.dispose(),p.dispose()}}var la=new pt,ua=new W(1,1),da=new de(1),fa=new _t,pa=new _e,ma=new H,ha=[],ga=[],_a=new Float32Array(16),eo=new Float32Array(9),to=new Float32Array(4);function no(e,t,n){let r=e[0];if(r<=0||r>0)return e;let i=t*n,a=ha[i];if(a===void 0&&(a=new Float32Array(i),ha[i]=a),t!==0){r.toArray(a,0);for(let r=1,i=0;r!==t;++r)i+=n,e[r].toArray(a,i)}return a}function ro(e,t){if(e.length!==t.length)return!1;for(let n=0,r=e.length;n<r;n++)if(e[n]!==t[n])return!1;return!0}function io(e,t){for(let n=0,r=t.length;n<r;n++)e[n]=t[n]}function ao(e,t){let n=ga[t];n===void 0&&(n=new Int32Array(t),ga[t]=n);for(let r=0;r!==t;++r)n[r]=e.allocateTextureUnit();return n}function oo(e,t){let n=this.cache;n[0]!==t&&(e.uniform1f(this.addr,t),n[0]=t)}function so(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y)&&(e.uniform2f(this.addr,t.x,t.y),n[0]=t.x,n[1]=t.y);else{if(ro(n,t))return;e.uniform2fv(this.addr,t),io(n,t)}}function co(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z)&&(e.uniform3f(this.addr,t.x,t.y,t.z),n[0]=t.x,n[1]=t.y,n[2]=t.z);else if(t.r!==void 0)(n[0]!==t.r||n[1]!==t.g||n[2]!==t.b)&&(e.uniform3f(this.addr,t.r,t.g,t.b),n[0]=t.r,n[1]=t.g,n[2]=t.b);else{if(ro(n,t))return;e.uniform3fv(this.addr,t),io(n,t)}}function lo(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z||n[3]!==t.w)&&(e.uniform4f(this.addr,t.x,t.y,t.z,t.w),n[0]=t.x,n[1]=t.y,n[2]=t.z,n[3]=t.w);else{if(ro(n,t))return;e.uniform4fv(this.addr,t),io(n,t)}}function uo(e,t){let n=this.cache,r=t.elements;if(r===void 0){if(ro(n,t))return;e.uniformMatrix2fv(this.addr,!1,t),io(n,t)}else{if(ro(n,r))return;to.set(r),e.uniformMatrix2fv(this.addr,!1,to),io(n,r)}}function fo(e,t){let n=this.cache,r=t.elements;if(r===void 0){if(ro(n,t))return;e.uniformMatrix3fv(this.addr,!1,t),io(n,t)}else{if(ro(n,r))return;eo.set(r),e.uniformMatrix3fv(this.addr,!1,eo),io(n,r)}}function po(e,t){let n=this.cache,r=t.elements;if(r===void 0){if(ro(n,t))return;e.uniformMatrix4fv(this.addr,!1,t),io(n,t)}else{if(ro(n,r))return;_a.set(r),e.uniformMatrix4fv(this.addr,!1,_a),io(n,r)}}function mo(e,t){let n=this.cache;n[0]!==t&&(e.uniform1i(this.addr,t),n[0]=t)}function ho(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y)&&(e.uniform2i(this.addr,t.x,t.y),n[0]=t.x,n[1]=t.y);else{if(ro(n,t))return;e.uniform2iv(this.addr,t),io(n,t)}}function go(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z)&&(e.uniform3i(this.addr,t.x,t.y,t.z),n[0]=t.x,n[1]=t.y,n[2]=t.z);else{if(ro(n,t))return;e.uniform3iv(this.addr,t),io(n,t)}}function _o(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z||n[3]!==t.w)&&(e.uniform4i(this.addr,t.x,t.y,t.z,t.w),n[0]=t.x,n[1]=t.y,n[2]=t.z,n[3]=t.w);else{if(ro(n,t))return;e.uniform4iv(this.addr,t),io(n,t)}}function es(e,t){let n=this.cache;n[0]!==t&&(e.uniform1ui(this.addr,t),n[0]=t)}function ts(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y)&&(e.uniform2ui(this.addr,t.x,t.y),n[0]=t.x,n[1]=t.y);else{if(ro(n,t))return;e.uniform2uiv(this.addr,t),io(n,t)}}function ns(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z)&&(e.uniform3ui(this.addr,t.x,t.y,t.z),n[0]=t.x,n[1]=t.y,n[2]=t.z);else{if(ro(n,t))return;e.uniform3uiv(this.addr,t),io(n,t)}}function rs(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z||n[3]!==t.w)&&(e.uniform4ui(this.addr,t.x,t.y,t.z,t.w),n[0]=t.x,n[1]=t.y,n[2]=t.z,n[3]=t.w);else{if(ro(n,t))return;e.uniform4uiv(this.addr,t),io(n,t)}}function is(e){return e.version===0&&(e.compareFunction=519,e.needsUpdate=!0),e}function as(e,t,n){let r=this.cache,i=n.allocateTextureUnit(),a;r[0]!==i&&(e.uniform1i(this.addr,i),r[0]=i),a=this.type===e.SAMPLER_2D_SHADOW?is(ua):la,n.setTexture2D(t||a,i)}function os(e,t,n){let r=this.cache,i=n.allocateTextureUnit();r[0]!==i&&(e.uniform1i(this.addr,i),r[0]=i),n.setTexture3D(t||pa,i)}function ss(e,t,n){let r=this.cache,i=n.allocateTextureUnit(),a;r[0]!==i&&(e.uniform1i(this.addr,i),r[0]=i),a=this.type===e.SAMPLER_CUBE_SHADOW?is(da):ma,n.setTextureCube(t||a,i)}function cs(e,t,n){let r=this.cache,i=n.allocateTextureUnit();r[0]!==i&&(e.uniform1i(this.addr,i),r[0]=i),n.setTexture2DArray(t||fa,i)}function ls(e){switch(e){case 5126:return oo;case 35664:return so;case 35665:return co;case 35666:return lo;case 35674:return uo;case 35675:return fo;case 35676:return po;case 5124:case 35670:return mo;case 35667:case 35671:return ho;case 35668:case 35672:return go;case 35669:case 35673:return _o;case 5125:return es;case 36294:return ts;case 36295:return ns;case 36296:return rs;case 35678:case 36198:case 36298:case 36306:case 35682:return as;case 35679:case 36299:case 36307:return os;case 35680:case 36300:case 36308:case 36293:return ss;case 36289:case 36303:case 36311:case 36292:return cs}}function us(e,t){e.uniform1fv(this.addr,t)}function ds(e,t){let n=no(t,this.size,2);e.uniform2fv(this.addr,n)}function fs(e,t){let n=no(t,this.size,3);e.uniform3fv(this.addr,n)}function ps(e,t){let n=no(t,this.size,4);e.uniform4fv(this.addr,n)}function ms(e,t){let n=no(t,this.size,4);e.uniformMatrix2fv(this.addr,!1,n)}function hs(e,t){let n=no(t,this.size,9);e.uniformMatrix3fv(this.addr,!1,n)}function gs(e,t){let n=no(t,this.size,16);e.uniformMatrix4fv(this.addr,!1,n)}function _s(e,t){e.uniform1iv(this.addr,t)}function ec(e,t){e.uniform2iv(this.addr,t)}function tc(e,t){e.uniform3iv(this.addr,t)}function nc(e,t){e.uniform4iv(this.addr,t)}function rc(e,t){e.uniform1uiv(this.addr,t)}function ic(e,t){e.uniform2uiv(this.addr,t)}function ac(e,t){e.uniform3uiv(this.addr,t)}function oc(e,t){e.uniform4uiv(this.addr,t)}function sc(e,t,n){let r=this.cache,i=t.length,a=ao(n,i),o;ro(r,a)||(e.uniform1iv(this.addr,a),io(r,a)),o=this.type===e.SAMPLER_2D_SHADOW?is(ua):la;for(let e=0;e!==i;++e)n.setTexture2D(t[e]||o,a[e])}function cc(e,t,n){let r=this.cache,i=t.length,a=ao(n,i);ro(r,a)||(e.uniform1iv(this.addr,a),io(r,a));for(let e=0;e!==i;++e)n.setTexture3D(t[e]||pa,a[e])}function lc(e,t,n){let r=this.cache,i=t.length,a=ao(n,i),o;ro(r,a)||(e.uniform1iv(this.addr,a),io(r,a)),o=this.type===e.SAMPLER_CUBE_SHADOW?is(da):ma;for(let e=0;e!==i;++e)n.setTextureCube(t[e]||o,a[e])}function uc(e,t,n){let r=this.cache,i=t.length,a=ao(n,i);ro(r,a)||(e.uniform1iv(this.addr,a),io(r,a));for(let e=0;e!==i;++e)n.setTexture2DArray(t[e]||fa,a[e])}function dc(e){switch(e){case 5126:return us;case 35664:return ds;case 35665:return fs;case 35666:return ps;case 35674:return ms;case 35675:return hs;case 35676:return gs;case 5124:case 35670:return _s;case 35667:case 35671:return ec;case 35668:case 35672:return tc;case 35669:case 35673:return nc;case 5125:return rc;case 36294:return ic;case 36295:return ac;case 36296:return oc;case 35678:case 36198:case 36298:case 36306:case 35682:return sc;case 35679:case 36299:case 36307:return cc;case 35680:case 36300:case 36308:case 36293:return lc;case 36289:case 36303:case 36311:case 36292:return uc}}var fc=class{constructor(e,t,n){this.id=e,this.addr=n,this.cache=[],this.type=t.type,this.setValue=ls(t.type)}},pc=class{constructor(e,t,n){this.id=e,this.addr=n,this.cache=[],this.type=t.type,this.size=t.size,this.setValue=dc(t.type)}},mc=class{constructor(e){this.id=e,this.seq=[],this.map={}}setValue(e,t,n){let r=this.seq;for(let i=0,a=r.length;i!==a;++i){let a=r[i];a.setValue(e,t[a.id],n)}}},hc=/(\w+)(\])?(\[|\.)?/g;function gc(e,t){e.seq.push(t),e.map[t.id]=t}function _c(e,t,n){let r=e.name,i=r.length;for(hc.lastIndex=0;;){let a=hc.exec(r),o=hc.lastIndex,s=a[1],c=a[2]===`]`,l=a[3];if(c&&(s|=0),l===void 0||l===`[`&&o+2===i){gc(n,l===void 0?new fc(s,e,t):new pc(s,e,t));break}{let e=n.map[s];e===void 0&&(e=new mc(s),gc(n,e)),n=e}}}var el=class{constructor(e,t){this.seq=[],this.map={};let n=e.getProgramParameter(t,e.ACTIVE_UNIFORMS);for(let r=0;r<n;++r){let n=e.getActiveUniform(t,r);_c(n,e.getUniformLocation(t,n.name),this)}let r=[],i=[];for(let t of this.seq)t.type===e.SAMPLER_2D_SHADOW||t.type===e.SAMPLER_CUBE_SHADOW||t.type===e.SAMPLER_2D_ARRAY_SHADOW?r.push(t):i.push(t);r.length>0&&(this.seq=r.concat(i))}setValue(e,t,n,r){let i=this.map[t];i!==void 0&&i.setValue(e,n,r)}setOptional(e,t,n){let r=t[n];r!==void 0&&this.setValue(e,n,r)}static upload(e,t,n,r){for(let i=0,a=t.length;i!==a;++i){let a=t[i],o=n[a.id];o.needsUpdate!==!1&&a.setValue(e,o.value,r)}}static seqWithValue(e,t){let n=[];for(let r=0,i=e.length;r!==i;++r){let i=e[r];i.id in t&&n.push(i)}return n}};function tl(e,t,n){let r=e.createShader(t);return e.shaderSource(r,n),e.compileShader(r),r}var nl=37297,rl=0;function il(e,t){let n=e.split(`
`),r=[],i=Math.max(t-6,0),a=Math.min(t+6,n.length);for(let e=i;e<a;e++){let i=e+1;r.push(`${i===t?`>`:` `} ${i}: ${n[e]}`)}return r.join(`
`)}var al=new f;function ol(e){B._getMatrix(al,B.workingColorSpace,e);let t=`mat3( ${al.elements.map(e=>e.toFixed(4))} )`;switch(B.getTransfer(e)){case m:return[t,`LinearTransferOETF`];case an:return[t,`sRGBTransferOETF`];default:return y(`WebGLProgram: Unsupported color space: `,e),[t,`LinearTransferOETF`]}}function sl(e,t,n){let r=e.getShaderParameter(t,e.COMPILE_STATUS),i=(e.getShaderInfoLog(t)||``).trim();if(r&&i===``)return``;let a=/ERROR: 0:(\d+)/.exec(i);if(a){let r=parseInt(a[1]);return n.toUpperCase()+`

`+i+`

`+il(e.getShaderSource(t),r)}return i}var cl={1:`Linear`,2:`Reinhard`,3:`Cineon`,4:`ACESFilmic`,6:`AgX`,7:`Neutral`,5:`Custom`},ll=new T;function ul(e){let t=[];for(let n in e){let r=e[n];r!==!1&&t.push(`#define `+n+` `+r)}return t.join(`
`)}function dl(e,t){let n={},r=e.getProgramParameter(t,e.ACTIVE_ATTRIBUTES);for(let i=0;i<r;i++){let r=e.getActiveAttrib(t,i),a=r.name,o=1;r.type===e.FLOAT_MAT2&&(o=2),r.type===e.FLOAT_MAT3&&(o=3),r.type===e.FLOAT_MAT4&&(o=4),n[a]={type:r.type,location:e.getAttribLocation(t,a),locationSize:o}}return n}function fl(e){return e!==``}function pl(e,t){let n=t.numSpotLightShadows+t.numSpotLightMaps-t.numSpotLightShadowsWithMaps;return e.replace(/NUM_SUN_LIGHTS/g,t.numSunLights).replace(/NUM_DIR_LIGHTS/g,t.numDirLights).replace(/NUM_SPOT_LIGHTS/g,t.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,t.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,n).replace(/NUM_RECT_AREA_LIGHTS/g,t.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,t.numPointLights).replace(/NUM_HEMI_LIGHTS/g,t.numHemiLights).replace(/NUM_SUN_LIGHT_SHADOWS/g,t.numSunLightShadows).replace(/NUM_DIR_LIGHT_SHADOWS/g,t.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,t.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,t.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,t.numPointLightShadows).replace(/NUM_LIGHT_PROBE_GRIDS/g,t.numLightProbeGrids)}function ml(e,t){return e.replace(/NUM_CLIPPING_PLANES/g,t.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,t.numClippingPlanes-t.numClipIntersection)}var hl=/^[ \t]*#include +<([\w\d./]+)>/gm;function gl(e){return e.replace(hl,_l)}function _l(e,t){let n=K[t];if(n===void 0)throw Error(`THREE.WebGLProgram: Can not resolve #include <`+t+`>`);return gl(n)}var eu=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function tu(e){return e.replace(eu,nu)}function nu(e,t,n,r){let i=``;for(let e=parseInt(t);e<parseInt(n);e++)i+=r.replace(/\[\s*i\s*\]/g,`[ `+e+` ]`).replace(/UNROLLED_LOOP_INDEX/g,e);return i}function ru(e){let t=`precision ${e.precision} float;
	precision ${e.precision} int;
	precision ${e.precision} sampler2D;
	precision ${e.precision} samplerCube;
	precision ${e.precision} sampler3D;
	precision ${e.precision} sampler2DArray;
	precision ${e.precision} sampler2DShadow;
	precision ${e.precision} samplerCubeShadow;
	precision ${e.precision} sampler2DArrayShadow;
	precision ${e.precision} isampler2D;
	precision ${e.precision} isampler3D;
	precision ${e.precision} isamplerCube;
	precision ${e.precision} isampler2DArray;
	precision ${e.precision} usampler2D;
	precision ${e.precision} usampler3D;
	precision ${e.precision} usamplerCube;
	precision ${e.precision} usampler2DArray;
	`;return e.precision===`highp`?t+=`
#define HIGH_PRECISION`:e.precision===`mediump`?t+=`
#define MEDIUM_PRECISION`:e.precision===`lowp`&&(t+=`
#define LOW_PRECISION`),t}var iu={1:`SHADOWMAP_TYPE_PCF`,3:`SHADOWMAP_TYPE_VSM`},au={302:`ENVMAP_MODE_REFRACTION`},ou={0:`ENVMAP_BLENDING_MULTIPLY`,1:`ENVMAP_BLENDING_MIX`,2:`ENVMAP_BLENDING_ADD`};function su(e,t,n,r){let i=e.getContext(),a=n.defines,o=n.vertexShader,s=n.fragmentShader,c=function(e){return iu[e.shadowMapType]||`SHADOWMAP_TYPE_BASIC`}(n),l=n.envMapPMREM===!0?`ENVMAP_TYPE_PMREM`:`ENVMAP_TYPE_CUBE`,u=n.envMap===!1?`ENVMAP_MODE_REFLECTION`:au[n.envMapMode]||`ENVMAP_MODE_REFLECTION`,d=n.envMap===!1?`ENVMAP_BLENDING_NONE`:ou[n.combine]||`ENVMAP_BLENDING_NONE`,f=[n.extensionClipCullDistance?`#extension GL_ANGLE_clip_cull_distance : require`:``,n.extensionMultiDraw?`#extension GL_ANGLE_multi_draw : require`:``].filter(fl).join(`
`),p=ul(a),m=i.createProgram(),h,g,_=n.glslVersion?`#version `+n.glslVersion+`
`:``;n.isRawShaderMaterial?((h=[`#define SHADER_TYPE `+n.shaderType,`#define SHADER_NAME `+n.shaderName,p].filter(fl).join(`
`)).length>0&&(h+=`
`),(g=[`#define SHADER_TYPE `+n.shaderType,`#define SHADER_NAME `+n.shaderName,p].filter(fl).join(`
`)).length>0&&(g+=`
`)):(h=[ru(n),`#define SHADER_TYPE `+n.shaderType,`#define SHADER_NAME `+n.shaderName,p,n.extensionClipCullDistance?`#define USE_CLIP_DISTANCE`:``,n.batching?`#define USE_BATCHING`:``,n.batchingColor?`#define USE_BATCHING_COLOR`:``,n.instancing?`#define USE_INSTANCING`:``,n.instancingColor?`#define USE_INSTANCING_COLOR`:``,n.instancingMorph?`#define USE_INSTANCING_MORPH`:``,n.useFog&&n.fog?`#define USE_FOG`:``,n.useFog&&n.fogExp2?`#define FOG_EXP2`:``,n.map?`#define USE_MAP`:``,n.envMap?`#define USE_ENVMAP`:``,n.envMap?`#define `+u:``,n.lightMap?`#define USE_LIGHTMAP`:``,n.aoMap?`#define USE_AOMAP`:``,n.bumpMap?`#define USE_BUMPMAP`:``,n.normalMap?`#define USE_NORMALMAP`:``,n.normalMapObjectSpace?`#define USE_NORMALMAP_OBJECTSPACE`:``,n.normalMapTangentSpace?`#define USE_NORMALMAP_TANGENTSPACE`:``,n.displacementMap?`#define USE_DISPLACEMENTMAP`:``,n.emissiveMap?`#define USE_EMISSIVEMAP`:``,n.anisotropy?`#define USE_ANISOTROPY`:``,n.anisotropyMap?`#define USE_ANISOTROPYMAP`:``,n.clearcoatMap?`#define USE_CLEARCOATMAP`:``,n.clearcoatRoughnessMap?`#define USE_CLEARCOAT_ROUGHNESSMAP`:``,n.clearcoatNormalMap?`#define USE_CLEARCOAT_NORMALMAP`:``,n.diffuseRoughnessMap?`#define USE_DIFFUSE_ROUGHNESSMAP`:``,n.iridescenceMap?`#define USE_IRIDESCENCEMAP`:``,n.iridescenceThicknessMap?`#define USE_IRIDESCENCE_THICKNESSMAP`:``,n.specularMap?`#define USE_SPECULARMAP`:``,n.specularColorMap?`#define USE_SPECULAR_COLORMAP`:``,n.specularIntensityMap?`#define USE_SPECULAR_INTENSITYMAP`:``,n.roughnessMap?`#define USE_ROUGHNESSMAP`:``,n.metalnessMap?`#define USE_METALNESSMAP`:``,n.alphaMap?`#define USE_ALPHAMAP`:``,n.alphaHash?`#define USE_ALPHAHASH`:``,n.transmission?`#define USE_TRANSMISSION`:``,n.transmissionMap?`#define USE_TRANSMISSIONMAP`:``,n.thicknessMap?`#define USE_THICKNESSMAP`:``,n.sheenColorMap?`#define USE_SHEEN_COLORMAP`:``,n.sheenRoughnessMap?`#define USE_SHEEN_ROUGHNESSMAP`:``,n.mapUv?`#define MAP_UV `+n.mapUv:``,n.alphaMapUv?`#define ALPHAMAP_UV `+n.alphaMapUv:``,n.lightMapUv?`#define LIGHTMAP_UV `+n.lightMapUv:``,n.aoMapUv?`#define AOMAP_UV `+n.aoMapUv:``,n.emissiveMapUv?`#define EMISSIVEMAP_UV `+n.emissiveMapUv:``,n.bumpMapUv?`#define BUMPMAP_UV `+n.bumpMapUv:``,n.normalMapUv?`#define NORMALMAP_UV `+n.normalMapUv:``,n.displacementMapUv?`#define DISPLACEMENTMAP_UV `+n.displacementMapUv:``,n.metalnessMapUv?`#define METALNESSMAP_UV `+n.metalnessMapUv:``,n.roughnessMapUv?`#define ROUGHNESSMAP_UV `+n.roughnessMapUv:``,n.anisotropyMapUv?`#define ANISOTROPYMAP_UV `+n.anisotropyMapUv:``,n.clearcoatMapUv?`#define CLEARCOATMAP_UV `+n.clearcoatMapUv:``,n.clearcoatNormalMapUv?`#define CLEARCOAT_NORMALMAP_UV `+n.clearcoatNormalMapUv:``,n.clearcoatRoughnessMapUv?`#define CLEARCOAT_ROUGHNESSMAP_UV `+n.clearcoatRoughnessMapUv:``,n.diffuseRoughnessMapUv?`#define DIFFUSE_ROUGHNESSMAP_UV `+n.diffuseRoughnessMapUv:``,n.iridescenceMapUv?`#define IRIDESCENCEMAP_UV `+n.iridescenceMapUv:``,n.iridescenceThicknessMapUv?`#define IRIDESCENCE_THICKNESSMAP_UV `+n.iridescenceThicknessMapUv:``,n.sheenColorMapUv?`#define SHEEN_COLORMAP_UV `+n.sheenColorMapUv:``,n.sheenRoughnessMapUv?`#define SHEEN_ROUGHNESSMAP_UV `+n.sheenRoughnessMapUv:``,n.specularMapUv?`#define SPECULARMAP_UV `+n.specularMapUv:``,n.specularColorMapUv?`#define SPECULAR_COLORMAP_UV `+n.specularColorMapUv:``,n.specularIntensityMapUv?`#define SPECULAR_INTENSITYMAP_UV `+n.specularIntensityMapUv:``,n.transmissionMapUv?`#define TRANSMISSIONMAP_UV `+n.transmissionMapUv:``,n.thicknessMapUv?`#define THICKNESSMAP_UV `+n.thicknessMapUv:``,n.vertexTangents&&n.flatShading===!1?`#define USE_TANGENT`:``,n.vertexNormals?`#define HAS_NORMAL`:``,n.vertexColors?`#define USE_COLOR`:``,n.vertexAlphas?`#define USE_COLOR_ALPHA`:``,n.vertexUv1s?`#define USE_UV1`:``,n.vertexUv2s?`#define USE_UV2`:``,n.vertexUv3s?`#define USE_UV3`:``,n.pointsUvs?`#define USE_POINTS_UV`:``,n.flatShading?`#define FLAT_SHADED`:``,n.skinning?`#define USE_SKINNING`:``,n.morphTargets?`#define USE_MORPHTARGETS`:``,n.morphNormals&&n.flatShading===!1?`#define USE_MORPHNORMALS`:``,n.morphColors?`#define USE_MORPHCOLORS`:``,n.morphTargetsCount>0?`#define MORPHTARGETS_TEXTURE_STRIDE `+n.morphTextureStride:``,n.morphTargetsCount>0?`#define MORPHTARGETS_COUNT `+n.morphTargetsCount:``,n.doubleSided?`#define DOUBLE_SIDED`:``,n.flipSided?`#define FLIP_SIDED`:``,n.shadowMapEnabled?`#define USE_SHADOWMAP`:``,n.shadowMapEnabled?`#define `+c:``,n.sizeAttenuation?`#define USE_SIZEATTENUATION`:``,n.numLightProbes>0?`#define USE_LIGHT_PROBES`:``,n.logarithmicDepthBuffer?`#define USE_LOGARITHMIC_DEPTH_BUFFER`:``,n.reversedDepthBuffer?`#define USE_REVERSED_DEPTH_BUFFER`:``,`uniform mat4 modelMatrix;`,`uniform mat4 modelViewMatrix;`,`uniform mat4 projectionMatrix;`,`uniform mat4 viewMatrix;`,`uniform mat3 normalMatrix;`,`uniform vec3 cameraPosition;`,`uniform bool isOrthographic;`,`#ifdef USE_INSTANCING`,`	attribute mat4 instanceMatrix;`,`#endif`,`#ifdef USE_INSTANCING_COLOR`,`	attribute vec3 instanceColor;`,`#endif`,`#ifdef USE_INSTANCING_MORPH`,`	uniform sampler2D morphTexture;`,`#endif`,`attribute vec3 position;`,`attribute vec3 normal;`,`attribute vec2 uv;`,`#ifdef USE_UV1`,`	attribute vec2 uv1;`,`#endif`,`#ifdef USE_UV2`,`	attribute vec2 uv2;`,`#endif`,`#ifdef USE_UV3`,`	attribute vec2 uv3;`,`#endif`,`#ifdef USE_TANGENT`,`	attribute vec4 tangent;`,`#endif`,`#if defined( USE_COLOR_ALPHA )`,`	attribute vec4 color;`,`#elif defined( USE_COLOR )`,`	attribute vec3 color;`,`#endif`,`#ifdef USE_SKINNING`,`	attribute vec4 skinIndex;`,`	attribute vec4 skinWeight;`,`#endif`,`
`].filter(fl).join(`
`),g=[ru(n),`#define SHADER_TYPE `+n.shaderType,`#define SHADER_NAME `+n.shaderName,p,n.useFog&&n.fog?`#define USE_FOG`:``,n.useFog&&n.fogExp2?`#define FOG_EXP2`:``,n.alphaToCoverage?`#define ALPHA_TO_COVERAGE`:``,n.map?`#define USE_MAP`:``,n.matcap?`#define USE_MATCAP`:``,n.envMap?`#define USE_ENVMAP`:``,n.envMap?`#define `+l:``,n.envMap?`#define `+u:``,n.envMap?`#define `+d:``,n.envMapPMREM?`#define ENVMAP_MAX_LOD `+n.envMapMaxLod+`.0`:``,n.envMapPMREM?`#define ENVMAP_SIZE `+n.envMapSize+`.0`:``,n.lightMap?`#define USE_LIGHTMAP`:``,n.aoMap?`#define USE_AOMAP`:``,n.bumpMap?`#define USE_BUMPMAP`:``,n.normalMap?`#define USE_NORMALMAP`:``,n.normalMapObjectSpace?`#define USE_NORMALMAP_OBJECTSPACE`:``,n.normalMapTangentSpace?`#define USE_NORMALMAP_TANGENTSPACE`:``,n.packedNormalMap?`#define USE_PACKED_NORMALMAP`:``,n.emissiveMap?`#define USE_EMISSIVEMAP`:``,n.anisotropy?`#define USE_ANISOTROPY`:``,n.anisotropyMap?`#define USE_ANISOTROPYMAP`:``,n.clearcoat?`#define USE_CLEARCOAT`:``,n.clearcoatMap?`#define USE_CLEARCOATMAP`:``,n.clearcoatRoughnessMap?`#define USE_CLEARCOAT_ROUGHNESSMAP`:``,n.clearcoatNormalMap?`#define USE_CLEARCOAT_NORMALMAP`:``,n.diffuseRoughness?`#define USE_DIFFUSE_ROUGHNESS`:``,n.diffuseRoughnessMap?`#define USE_DIFFUSE_ROUGHNESSMAP`:``,n.dispersion?`#define USE_DISPERSION`:``,n.retroreflection?`#define USE_RETROREFLECTION`:``,n.iridescence?`#define USE_IRIDESCENCE`:``,n.iridescenceMap?`#define USE_IRIDESCENCEMAP`:``,n.iridescenceThicknessMap?`#define USE_IRIDESCENCE_THICKNESSMAP`:``,n.specularMap?`#define USE_SPECULARMAP`:``,n.specularColorMap?`#define USE_SPECULAR_COLORMAP`:``,n.specularIntensityMap?`#define USE_SPECULAR_INTENSITYMAP`:``,n.roughnessMap?`#define USE_ROUGHNESSMAP`:``,n.metalnessMap?`#define USE_METALNESSMAP`:``,n.alphaMap?`#define USE_ALPHAMAP`:``,n.alphaTest?`#define USE_ALPHATEST`:``,n.alphaHash?`#define USE_ALPHAHASH`:``,n.sheen?`#define USE_SHEEN`:``,n.sheenColorMap?`#define USE_SHEEN_COLORMAP`:``,n.sheenRoughnessMap?`#define USE_SHEEN_ROUGHNESSMAP`:``,n.transmission?`#define USE_TRANSMISSION`:``,n.transmissionMap?`#define USE_TRANSMISSIONMAP`:``,n.thicknessMap?`#define USE_THICKNESSMAP`:``,n.vertexTangents&&n.flatShading===!1?`#define USE_TANGENT`:``,n.vertexColors||n.instancingColor?`#define USE_COLOR`:``,n.vertexAlphas||n.batchingColor?`#define USE_COLOR_ALPHA`:``,n.vertexUv1s?`#define USE_UV1`:``,n.vertexUv2s?`#define USE_UV2`:``,n.vertexUv3s?`#define USE_UV3`:``,n.pointsUvs?`#define USE_POINTS_UV`:``,n.gradientMap?`#define USE_GRADIENTMAP`:``,n.flatShading?`#define FLAT_SHADED`:``,n.doubleSided?`#define DOUBLE_SIDED`:``,n.flipSided?`#define FLIP_SIDED`:``,n.shadowMapEnabled?`#define USE_SHADOWMAP`:``,n.shadowMapEnabled?`#define `+c:``,n.premultipliedAlpha?`#define PREMULTIPLIED_ALPHA`:``,n.numLightProbes>0?`#define USE_LIGHT_PROBES`:``,n.decodeVideoTexture?`#define DECODE_VIDEO_TEXTURE`:``,n.decodeVideoTextureEmissive?`#define DECODE_VIDEO_TEXTURE_EMISSIVE`:``,n.logarithmicDepthBuffer?`#define USE_LOGARITHMIC_DEPTH_BUFFER`:``,n.reversedDepthBuffer?`#define USE_REVERSED_DEPTH_BUFFER`:``,`uniform mat4 viewMatrix;`,`uniform vec3 cameraPosition;`,`uniform bool isOrthographic;`,n.toneMapping===0?``:`#define TONE_MAPPING`,n.toneMapping===0?``:K.tonemapping_pars_fragment,n.toneMapping===0?``:function(e,t){let n=cl[t];return n===void 0?(y(`WebGLProgram: Unsupported toneMapping:`,t),`vec3 toneMapping( vec3 color ) { return LinearToneMapping( color ); }`):`vec3 toneMapping( vec3 color ) { return `+n+`ToneMapping( color ); }`}(`toneMapping`,n.toneMapping),n.dithering?`#define DITHERING`:``,n.opaque?`#define OPAQUE`:``,K.colorspace_pars_fragment,function(e,t){let n=ol(t);return[`vec4 ${e}( vec4 value ) {`,`	return ${n[1]}( vec4( ${n[0]} * value.rgb, value.a ) );`,`}`].join(`
`)}(`linearToOutputTexel`,n.outputColorSpace),(B.getLuminanceCoefficients(ll),[`float luminance( const in vec3 rgb ) {`,`	const vec3 weights = vec3( ${ll.x.toFixed(4)}, ${ll.y.toFixed(4)}, ${ll.z.toFixed(4)} );`,`	return dot( weights, rgb );`,`}`].join(`
`)),n.useDepthPacking?`#define DEPTH_PACKING `+n.depthPacking:``,`
`].filter(fl).join(`
`)),o=gl(o),o=pl(o,n),o=ml(o,n),s=gl(s),s=pl(s,n),s=ml(s,n),o=tu(o),s=tu(s),n.isRawShaderMaterial!==!0&&(_=`#version 300 es
`,h=[f,`#define attribute in`,`#define varying out`,`#define texture2D texture`].join(`
`)+`
`+h,g=[`#define varying in`,n.glslVersion===`300 es`?``:`layout(location = 0) out highp vec4 pc_fragColor;`,n.glslVersion===`300 es`?``:`#define gl_FragColor pc_fragColor`,`#define gl_FragDepthEXT gl_FragDepth`,`#define texture2D texture`,`#define textureCube texture`,`#define texture2DProj textureProj`,`#define texture2DLodEXT textureLod`,`#define texture2DProjLodEXT textureProjLod`,`#define textureCubeLodEXT textureLod`,`#define texture2DGradEXT textureGrad`,`#define texture2DProjGradEXT textureProjGrad`,`#define textureCubeGradEXT textureGrad`].join(`
`)+`
`+g);let v=_+h+o,b=_+g+s,x=tl(i,i.VERTEX_SHADER,v),S=tl(i,i.FRAGMENT_SHADER,b);i.attachShader(m,x),i.attachShader(m,S),n.index0AttributeName===void 0?n.hasPositionAttribute===!0&&i.bindAttribLocation(m,0,`position`):i.bindAttribLocation(m,0,n.index0AttributeName),i.linkProgram(m);function C(t){if(e.debug.checkShaderErrors){let n=i.getProgramInfoLog(m)||``,r=i.getShaderInfoLog(x)||``,a=i.getShaderInfoLog(S)||``,o=n.trim(),s=r.trim(),c=a.trim(),l=!0,u=!0;if(i.getProgramParameter(m,i.LINK_STATUS)===!1){if(l=!1,typeof e.debug.onShaderError==`function`)e.debug.onShaderError(i,m,x,S);else{let e=sl(i,x,`vertex`),n=sl(i,S,`fragment`);N(`WebGLProgram: Shader Error `+i.getError()+` - VALIDATE_STATUS `+i.getProgramParameter(m,i.VALIDATE_STATUS)+`

Material Name: `+t.name+`
Material Type: `+t.type+`

Program Info Log: `+o+`
`+e+`
`+n)}}else o===``?(s===``||c===``)&&(u=!1):y(`WebGLProgram: Program Info Log:`,o);u&&(t.diagnostics={runnable:l,programLog:o,vertexShader:{log:s,prefix:h},fragmentShader:{log:c,prefix:g}})}i.deleteShader(x),i.deleteShader(S),w=new el(i,m),T=dl(i,m)}let w;this.getUniforms=function(){return w===void 0&&C(this),w};let T;this.getAttributes=function(){return T===void 0&&C(this),T};let E=n.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return E===!1&&(E=i.getProgramParameter(m,nl)),E},this.destroy=function(){r.releaseStatesOfProgram(this),i.deleteProgram(m),this.program=void 0},this.type=n.shaderType,this.name=n.shaderName,this.id=rl++,this.cacheKey=t,this.usedTimes=1,this.program=m,this.vertexShader=x,this.fragmentShader=S,this}var cu=0,lu=class{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(e,t,n){let r=this._getShaderCacheForMaterial(e);return r.has(t)===!1&&(r.add(t),t.usedTimes++),r.has(n)===!1&&(r.add(n),n.usedTimes++),this}remove(e){let t=this.materialCache.get(e);for(let e of t)e.usedTimes--,e.usedTimes===0&&this.shaderCache.delete(e.code);return this.materialCache.delete(e),this}getVertexShaderStage(e){return this._getShaderStage(e.vertexShader)}getFragmentShaderStage(e){return this._getShaderStage(e.fragmentShader)}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(e){let t=this.materialCache,n=t.get(e);return n===void 0&&(n=new Set,t.set(e,n)),n}_getShaderStage(e){let t=this.shaderCache,n=t.get(e);return n===void 0&&(n=new uu(e),t.set(e,n)),n}},uu=class{constructor(e){this.id=cu++,this.code=e,this.usedTimes=0}};function du(e,t,n,r,i,o){let s=new g,c=new lu,l=new Set,u=[],d=new Map,f=r.logarithmicDepthBuffer,p={MeshDepthMaterial:`depth`,MeshDistanceMaterial:`distance`,MeshNormalMaterial:`normal`,MeshBasicMaterial:`basic`,MeshLambertMaterial:`lambert`,MeshPhongMaterial:`phong`,MeshToonMaterial:`toon`,MeshStandardMaterial:`physical`,MeshPhysicalMaterial:`physical`,MeshMatcapMaterial:`matcap`,LineBasicMaterial:`basic`,LineDashedMaterial:`dashed`,PointsMaterial:`points`,ShadowMaterial:`shadow`,SpriteMaterial:`sprite`};function m(e){return l.add(e),e===0?`uv`:`uv${e}`}function h(e,t){e.push(t.precision),e.push(t.outputColorSpace),e.push(t.envMapMode),e.push(t.envMapPMREM),e.push(t.envMapMaxLod),e.push(t.envMapSize),e.push(t.mapUv),e.push(t.alphaMapUv),e.push(t.lightMapUv),e.push(t.aoMapUv),e.push(t.bumpMapUv),e.push(t.normalMapUv),e.push(t.displacementMapUv),e.push(t.emissiveMapUv),e.push(t.metalnessMapUv),e.push(t.roughnessMapUv),e.push(t.anisotropyMapUv),e.push(t.clearcoatMapUv),e.push(t.clearcoatNormalMapUv),e.push(t.clearcoatRoughnessMapUv),e.push(t.diffuseRoughnessMapUv),e.push(t.iridescenceMapUv),e.push(t.iridescenceThicknessMapUv),e.push(t.sheenColorMapUv),e.push(t.sheenRoughnessMapUv),e.push(t.specularMapUv),e.push(t.specularColorMapUv),e.push(t.specularIntensityMapUv),e.push(t.transmissionMapUv),e.push(t.thicknessMapUv),e.push(t.combine),e.push(t.fogExp2),e.push(t.sizeAttenuation),e.push(t.morphTargetsCount),e.push(t.numSunLights),e.push(t.numDirLights),e.push(t.numPointLights),e.push(t.numSpotLights),e.push(t.numSpotLightMaps),e.push(t.numHemiLights),e.push(t.numRectAreaLights),e.push(t.numSunLightShadows),e.push(t.numDirLightShadows),e.push(t.numPointLightShadows),e.push(t.numSpotLightShadows),e.push(t.numSpotLightShadowsWithMaps),e.push(t.numLightProbes),e.push(t.numLightProbeGrids),e.push(t.shadowMapType),e.push(t.toneMapping),e.push(t.numClippingPlanes),e.push(t.numClipIntersection),e.push(t.depthPacking)}function _(e,t){s.disableAll(),t.instancing&&s.enable(0),t.instancingColor&&s.enable(1),t.instancingMorph&&s.enable(2),t.matcap&&s.enable(3),t.envMap&&s.enable(4),t.normalMapObjectSpace&&s.enable(5),t.normalMapTangentSpace&&s.enable(6),t.clearcoat&&s.enable(7),t.iridescence&&s.enable(8),t.alphaTest&&s.enable(9),t.vertexColors&&s.enable(10),t.vertexAlphas&&s.enable(11),t.vertexUv1s&&s.enable(12),t.vertexUv2s&&s.enable(13),t.vertexUv3s&&s.enable(14),t.vertexTangents&&s.enable(15),t.anisotropy&&s.enable(16),t.alphaHash&&s.enable(17),t.batching&&s.enable(18),t.dispersion&&s.enable(19),t.retroreflection&&s.enable(24),t.diffuseRoughness&&s.enable(25),t.batchingColor&&s.enable(20),t.gradientMap&&s.enable(21),t.packedNormalMap&&s.enable(22),t.vertexNormals&&s.enable(23),e.push(s.mask),s.disableAll(),t.fog&&s.enable(0),t.useFog&&s.enable(1),t.flatShading&&s.enable(2),t.logarithmicDepthBuffer&&s.enable(3),t.reversedDepthBuffer&&s.enable(4),t.skinning&&s.enable(5),t.morphTargets&&s.enable(6),t.morphNormals&&s.enable(7),t.morphColors&&s.enable(8),t.premultipliedAlpha&&s.enable(9),t.shadowMapEnabled&&s.enable(10),t.doubleSided&&s.enable(11),t.flipSided&&s.enable(12),t.useDepthPacking&&s.enable(13),t.dithering&&s.enable(14),t.transmission&&s.enable(15),t.sheen&&s.enable(16),t.opaque&&s.enable(17),t.pointsUvs&&s.enable(18),t.decodeVideoTexture&&s.enable(19),t.decodeVideoTextureEmissive&&s.enable(20),t.alphaToCoverage&&s.enable(21),t.numLightProbeGrids>0&&s.enable(22),t.hasPositionAttribute&&s.enable(23),e.push(s.mask)}return{getParameters:function(i,a,s,u,d,h){var g;let _=u.fog,v=d.geometry,b=i.isMeshStandardMaterial||i.isMeshLambertMaterial||i.isMeshPhongMaterial?u.environment:null,x=i.isMeshStandardMaterial||i.isMeshLambertMaterial&&!i.envMap||i.isMeshPhongMaterial&&!i.envMap,S=t.get(i.envMap||b,x),C=p[i.type],w=r.precision;i.precision!==null&&(w=r.getMaxPrecision(i.precision))!==i.precision&&y(`WebGLProgram.getParameters:`,i.precision,`not supported, using`,w,`instead.`);let T=v.morphAttributes.position||v.morphAttributes.normal||v.morphAttributes.color,E=T===void 0?0:T.length,D=0,O,k,ee,A;if(v.morphAttributes.position!==void 0&&(D=1),v.morphAttributes.normal!==void 0&&(D=2),v.morphAttributes.color!==void 0&&(D=3),C){let e=ur[C];O=e.vertexShader,k=e.fragmentShader}else{O=i.vertexShader,k=i.fragmentShader;let e=c.getVertexShaderStage(i),t=c.getFragmentShaderStage(i);c.update(i,e,t),ee=e.id,A=t.id}let j=e.getRenderTarget(),te=e.state.buffers.depth.getReversed(),M=d.isInstancedMesh===!0,N=d.isBatchedMesh===!0,P=!!i.map,ne=!!i.matcap,re=!!S,F=re&&S.isPMREMTexture===!0,I=!!i.aoMap,ie=!!i.lightMap,ae=!!i.bumpMap&&i.wireframe===!1,L=!!i.normalMap,oe=!!i.displacementMap,se=!!i.emissiveMap,ce=!!i.metalnessMap,le=!!i.roughnessMap,ue=i.anisotropy>0,de=i.clearcoat>0,R=i.diffuseRoughness>0,fe=i.dispersion>0,pe=i.retroreflectivity>0,me=i.iridescence>0,he=i.sheen>0,ge=i.transmission>0,_e=ue&&!!i.anisotropyMap,et=de&&!!i.clearcoatMap,tt=de&&!!i.clearcoatNormalMap,nt=de&&!!i.clearcoatRoughnessMap,rt=R&&!!i.diffuseRoughnessMap,it=me&&!!i.iridescenceMap,at=me&&!!i.iridescenceThicknessMap,ot=he&&!!i.sheenColorMap,st=he&&!!i.sheenRoughnessMap,ct=!!i.specularMap,lt=!!i.specularColorMap,ut=!!i.specularIntensityMap,dt=ge&&!!i.transmissionMap,ft=ge&&!!i.thicknessMap,pt=!!i.gradientMap,mt=!!i.alphaMap,ht=i.alphaTest>0,gt=!!i.alphaHash,_t=!!i.extensions,en=0;i.toneMapped&&(j===null||j.isXRRenderTarget===!0)&&(en=e.toneMapping);let tn=F?S.isCompressedCubeTexture?S.image[0].mipmaps:S.mipmaps:null,nn={shaderID:C,shaderType:i.type,shaderName:i.name,vertexShader:O,fragmentShader:k,defines:i.defines,customVertexShaderID:ee,customFragmentShaderID:A,isRawShaderMaterial:i.isRawShaderMaterial===!0,glslVersion:i.glslVersion,precision:w,batching:N,batchingColor:N&&d._colorsTexture!==null,instancing:M,instancingColor:M&&d.instanceColor!==null,instancingMorph:M&&d.morphTexture!==null,outputColorSpace:j===null?e.outputColorSpace:j.isXRRenderTarget===!0?j.texture.colorSpace:B.workingColorSpace,alphaToCoverage:!!i.alphaToCoverage,map:P,matcap:ne,envMap:re,envMapMode:re&&S.mapping,envMapPMREM:F,envMapMaxLod:F?tn.length-1:null,envMapSize:F?tn[0].width:null,aoMap:I,lightMap:ie,bumpMap:ae,normalMap:L,displacementMap:oe,emissiveMap:se,normalMapObjectSpace:L&&i.normalMapType===1,normalMapTangentSpace:L&&i.normalMapType===0,packedNormalMap:L&&i.normalMapType===0&&((g=i.normalMap.format)===1030||g===37490||g===36285),metalnessMap:ce,roughnessMap:le,anisotropy:ue,anisotropyMap:_e,clearcoat:de,clearcoatMap:et,clearcoatNormalMap:tt,clearcoatRoughnessMap:nt,diffuseRoughness:R,diffuseRoughnessMap:rt,dispersion:fe,retroreflection:pe,iridescence:me,iridescenceMap:it,iridescenceThicknessMap:at,sheen:he,sheenColorMap:ot,sheenRoughnessMap:st,specularMap:ct,specularColorMap:lt,specularIntensityMap:ut,transmission:ge,transmissionMap:dt,thicknessMap:ft,gradientMap:pt,opaque:i.transparent===!1&&i.blending===1&&i.alphaToCoverage===!1,alphaMap:mt,alphaTest:ht,alphaHash:gt,combine:i.combine,mapUv:P&&m(i.map.channel),aoMapUv:I&&m(i.aoMap.channel),lightMapUv:ie&&m(i.lightMap.channel),bumpMapUv:ae&&m(i.bumpMap.channel),normalMapUv:L&&m(i.normalMap.channel),displacementMapUv:oe&&m(i.displacementMap.channel),emissiveMapUv:se&&m(i.emissiveMap.channel),metalnessMapUv:ce&&m(i.metalnessMap.channel),roughnessMapUv:le&&m(i.roughnessMap.channel),anisotropyMapUv:_e&&m(i.anisotropyMap.channel),clearcoatMapUv:et&&m(i.clearcoatMap.channel),clearcoatNormalMapUv:tt&&m(i.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:nt&&m(i.clearcoatRoughnessMap.channel),diffuseRoughnessMapUv:rt&&m(i.diffuseRoughnessMap.channel),iridescenceMapUv:it&&m(i.iridescenceMap.channel),iridescenceThicknessMapUv:at&&m(i.iridescenceThicknessMap.channel),sheenColorMapUv:ot&&m(i.sheenColorMap.channel),sheenRoughnessMapUv:st&&m(i.sheenRoughnessMap.channel),specularMapUv:ct&&m(i.specularMap.channel),specularColorMapUv:lt&&m(i.specularColorMap.channel),specularIntensityMapUv:ut&&m(i.specularIntensityMap.channel),transmissionMapUv:dt&&m(i.transmissionMap.channel),thicknessMapUv:ft&&m(i.thicknessMap.channel),alphaMapUv:mt&&m(i.alphaMap.channel),vertexTangents:!!v.attributes.tangent&&(L||ue),vertexNormals:!!v.attributes.normal,vertexColors:i.vertexColors,vertexAlphas:i.vertexColors===!0&&!!v.attributes.color&&v.attributes.color.itemSize===4,pointsUvs:d.isPoints===!0&&!!v.attributes.uv&&(P||mt),fog:!!_,useFog:i.fog===!0,fogExp2:!!_&&_.isFogExp2,flatShading:i.wireframe===!1&&(i.flatShading===!0||v.attributes.normal===void 0&&L===!1&&(i.isMeshLambertMaterial||i.isMeshPhongMaterial||i.isMeshStandardMaterial||i.isMeshPhysicalMaterial)),sizeAttenuation:i.sizeAttenuation===!0,logarithmicDepthBuffer:f,reversedDepthBuffer:te,skinning:d.isSkinnedMesh===!0,hasPositionAttribute:v.attributes.position!==void 0,morphTargets:v.morphAttributes.position!==void 0,morphNormals:v.morphAttributes.normal!==void 0,morphColors:v.morphAttributes.color!==void 0,morphTargetsCount:E,morphTextureStride:D,numSunLights:a.sun.length,numDirLights:a.directional.length,numPointLights:a.point.length,numSpotLights:a.spot.length,numSpotLightMaps:a.spotLightMap.length,numRectAreaLights:a.rectArea.length,numHemiLights:a.hemi.length,numSunLightShadows:a.sunShadowMap.length,numDirLightShadows:a.directionalShadowMap.length,numPointLightShadows:a.pointShadowMap.length,numSpotLightShadows:a.spotShadowMap.length,numSpotLightShadowsWithMaps:a.numSpotLightShadowsWithMaps,numLightProbes:a.numLightProbes,numLightProbeGrids:h.filter(e=>e.texture!==null).length,numClippingPlanes:o.numPlanes,numClipIntersection:o.numIntersection,dithering:i.dithering,shadowMapEnabled:e.shadowMap.enabled&&s.length>0,shadowMapType:e.shadowMap.type,toneMapping:en,decodeVideoTexture:P&&i.map.isVideoTexture===!0&&B.getTransfer(i.map.colorSpace)===`srgb`,decodeVideoTextureEmissive:se&&i.emissiveMap.isVideoTexture===!0&&B.getTransfer(i.emissiveMap.colorSpace)===`srgb`,premultipliedAlpha:i.premultipliedAlpha,doubleSided:i.side===2,flipSided:i.side===1,useDepthPacking:i.depthPacking>=0,depthPacking:i.depthPacking||0,index0AttributeName:i.index0AttributeName,extensionClipCullDistance:_t&&i.extensions.clipCullDistance===!0&&n.has(`WEBGL_clip_cull_distance`),extensionMultiDraw:(_t&&i.extensions.multiDraw===!0||N)&&n.has(`WEBGL_multi_draw`),rendererExtensionParallelShaderCompile:n.has(`KHR_parallel_shader_compile`),customProgramCacheKey:i.customProgramCacheKey()};return nn.vertexUv1s=l.has(1),nn.vertexUv2s=l.has(2),nn.vertexUv3s=l.has(3),l.clear(),nn},getProgramCacheKey:function(t){let n=[];if(t.shaderID?n.push(t.shaderID):(n.push(t.customVertexShaderID),n.push(t.customFragmentShaderID)),t.defines!==void 0)for(let e in t.defines)n.push(e),n.push(t.defines[e]);return t.isRawShaderMaterial===!1&&(h(n,t),_(n,t),n.push(e.outputColorSpace)),n.push(t.customProgramCacheKey),n.join()},getUniforms:function(e){let t=p[e.type],n;if(t){let e=ur[t];n=a.clone(e.uniforms)}else n=e.uniforms;return n},acquireProgram:function(t,n){let r=d.get(n);return r===void 0?(r=new su(e,n,t,i),u.push(r),d.set(n,r)):++r.usedTimes,r},releaseProgram:function(e){if(--e.usedTimes===0){let t=u.indexOf(e);u[t]=u[u.length-1],u.pop(),d.delete(e.cacheKey),e.destroy()}},releaseShaderCache:function(e){c.remove(e)},programs:u,dispose:function(){c.dispose()}}}function fu(){let e=new WeakMap;return{has:function(t){return e.has(t)},get:function(t){let n=e.get(t);return n===void 0&&(n={},e.set(t,n)),n},remove:function(t){e.delete(t)},update:function(t,n,r){e.get(t)[n]=r},dispose:function(){e=new WeakMap}}}function pu(e,t){return e.groupOrder===t.groupOrder?e.renderOrder===t.renderOrder?e.material.id===t.material.id?e.materialVariant===t.materialVariant?e.z===t.z?e.id-t.id:e.z-t.z:e.materialVariant-t.materialVariant:e.material.id-t.material.id:e.renderOrder-t.renderOrder:e.groupOrder-t.groupOrder}function mu(e,t){return e.groupOrder===t.groupOrder?e.renderOrder===t.renderOrder?e.z===t.z?e.id-t.id:t.z-e.z:e.renderOrder-t.renderOrder:e.groupOrder-t.groupOrder}function hu(){let e=[],t=0,n=[],r=[],i=[];function a(e){let t=0;return e.isInstancedMesh&&(t+=2),e.isSkinnedMesh&&(t+=1),t}function o(n,r,i,o,s,c){let l=e[t];return l===void 0?(l={id:n.id,object:n,geometry:r,material:i,materialVariant:a(n),groupOrder:o,renderOrder:n.renderOrder,z:s,group:c},e[t]=l):(l.id=n.id,l.object=n,l.geometry=r,l.material=i,l.materialVariant=a(n),l.groupOrder=o,l.renderOrder=n.renderOrder,l.z=s,l.group=c),t++,l}return{opaque:n,transmissive:r,transparent:i,init:function(){t=0,n.length=0,r.length=0,i.length=0},push:function(e,t,a,s,c,l,u){u.reversedDepth===!0&&(c=-c);let d=o(e,t,a,s,c,l);a.transmission>0?r.push(d):a.transparent===!0?i.push(d):n.push(d)},unshift:function(e,t,a,s,c,l){let u=o(e,t,a,s,c,l);a.transmission>0?r.unshift(u):a.transparent===!0?i.unshift(u):n.unshift(u)},finish:function(){for(let n=t,r=e.length;n<r;n++){let t=e[n];if(t.id===null)break;t.id=null,t.object=null,t.geometry=null,t.material=null,t.group=null}},sort:function(e,t){n.length>1&&n.sort(e||pu),r.length>1&&r.sort(t||mu),i.length>1&&i.sort(t||mu)}}}function gu(){let e=new WeakMap;return{get:function(t,n){let r=e.get(t),i;return r===void 0?(i=new hu,e.set(t,[i])):n>=r.length?(i=new hu,r.push(i)):i=r[n],i},dispose:function(){e=new WeakMap}}}function _u(){let e={};return{get:function(t){if(e[t.id]!==void 0)return e[t.id];let n;switch(t.type){case`SunLight`:case`DirectionalLight`:n={direction:new T,color:new G};break;case`SpotLight`:n={position:new T,direction:new T,color:new G,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case`PointLight`:n={position:new T,color:new G,distance:0,decay:0};break;case`HemisphereLight`:n={direction:new T,skyColor:new G,groundColor:new G};break;case`RectAreaLight`:n={color:new G,position:new T,halfWidth:new T,halfHeight:new T}}return e[t.id]=n,n}}}function ed(){let e={};return{get:function(t){if(e[t.id]!==void 0)return e[t.id];let n;switch(t.type){case`SunLight`:case`DirectionalLight`:case`SpotLight`:n={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new w};break;case`PointLight`:n={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new w,shadowCameraNear:1,shadowCameraFar:1e3}}return e[t.id]=n,n}}}var td=0;function nd(e,t){return(t.castShadow?2:0)-(e.castShadow?2:0)+ +!!t.map-!!e.map}function rd(e){let t=new _u,n=ed(),r={version:0,hash:{sunLength:-1,directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numSunShadows:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],sun:[],sunShadow:[],sunShadowMap:[],sunShadowMatrix:[],sunShadowCascade:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let e=0;e<9;e++)r.probe.push(new T);let i=new T,a=new S,o=new S;return{setup:function(i){let a=0,o=0,s=0;for(let e=0;e<9;e++)r.probe[e].set(0,0,0);let c=0,l=0,u=0,d=0,f=0,p=0,m=0,h=0,g=0,_=0,v=0,y=0,b=0,x=0;i.sort(nd);for(let e=0,S=i.length;e<S;e++){let S=i[e],C=S.color,w=S.intensity,T=S.distance,E=null;if(S.shadow&&S.shadow.map&&(E=S.shadow.map.texture.format===1030?S.shadow.map.texture:S.shadow.map.depthTexture||S.shadow.map.texture),S.isAmbientLight)a+=C.r*w,o+=C.g*w,s+=C.b*w;else if(S.isLightProbe){for(let e=0;e<9;e++)r.probe[e].addScaledVector(S.sh.coefficients[e],w);x++}else if(S.isSunLight){let e=t.get(S);if(e.color.copy(S.color).multiplyScalar(S.intensity),S.castShadow){let e=S.shadow,t=n.get(S);t.shadowIntensity=e.intensity,t.shadowBias=e.bias,t.shadowNormalBias=e.normalBias,t.shadowRadius=e.radius,t.shadowMapSize.copy(e.mapSize).multiply(e.getFrameExtents()),r.sunShadow[l]=t,r.sunShadowMap[l]=E;let i=e.getViewportCount();for(let t=0;t<i;t++)r.sunShadowMatrix[u+t]=e.getMatrix(t),r.sunShadowCascade[u+t]=e._cascadeData[t];u+=i,l++}r.sun[c]=e,c++}else if(S.isDirectionalLight){let e=t.get(S);if(e.color.copy(S.color).multiplyScalar(S.intensity),S.castShadow){let e=S.shadow,t=n.get(S);t.shadowIntensity=e.intensity,t.shadowBias=e.bias,t.shadowNormalBias=e.normalBias,t.shadowRadius=e.radius,t.shadowMapSize=e.mapSize,r.directionalShadow[d]=t,r.directionalShadowMap[d]=E,r.directionalShadowMatrix[d]=S.shadow.matrix,g++}r.directional[d]=e,d++}else if(S.isSpotLight){let e=t.get(S);e.position.setFromMatrixPosition(S.matrixWorld),e.color.copy(C).multiplyScalar(w),e.distance=T,e.coneCos=Math.cos(S.angle),e.penumbraCos=Math.cos(S.angle*(1-S.penumbra)),e.decay=S.decay,r.spot[p]=e;let i=S.shadow;if(S.map&&(r.spotLightMap[y]=S.map,y++,i.updateMatrices(S),S.castShadow&&b++),r.spotLightMatrix[p]=i.matrix,S.castShadow){let e=n.get(S);e.shadowIntensity=i.intensity,e.shadowBias=i.bias,e.shadowNormalBias=i.normalBias,e.shadowRadius=i.radius,e.shadowMapSize=i.mapSize,r.spotShadow[p]=e,r.spotShadowMap[p]=E,v++}p++}else if(S.isRectAreaLight){let e=t.get(S);e.color.copy(C).multiplyScalar(w),e.halfWidth.set(S.width*.5,0,0),e.halfHeight.set(0,S.height*.5,0),r.rectArea[m]=e,m++}else if(S.isPointLight){let e=t.get(S);if(e.color.copy(S.color).multiplyScalar(S.intensity),e.distance=S.distance,e.decay=S.decay,S.castShadow){let e=S.shadow,t=n.get(S);t.shadowIntensity=e.intensity,t.shadowBias=e.bias,t.shadowNormalBias=e.normalBias,t.shadowRadius=e.radius,t.shadowMapSize=e.mapSize,t.shadowCameraNear=e.camera.near,t.shadowCameraFar=e.camera.far,r.pointShadow[f]=t,r.pointShadowMap[f]=E,r.pointShadowMatrix[f]=S.shadow.matrix,_++}r.point[f]=e,f++}else if(S.isHemisphereLight){let e=t.get(S);e.skyColor.copy(S.color).multiplyScalar(w),e.groundColor.copy(S.groundColor).multiplyScalar(w),r.hemi[h]=e,h++}}m>0&&(e.has(`OES_texture_float_linear`)===!0?(r.rectAreaLTC1=q.LTC_FLOAT_1,r.rectAreaLTC2=q.LTC_FLOAT_2):(r.rectAreaLTC1=q.LTC_HALF_1,r.rectAreaLTC2=q.LTC_HALF_2)),r.ambient[0]=a,r.ambient[1]=o,r.ambient[2]=s;let S=r.hash;(S.sunLength!==c||S.directionalLength!==d||S.pointLength!==f||S.spotLength!==p||S.rectAreaLength!==m||S.hemiLength!==h||S.numSunShadows!==l||S.numDirectionalShadows!==g||S.numPointShadows!==_||S.numSpotShadows!==v||S.numSpotMaps!==y||S.numLightProbes!==x)&&(r.sun.length=c,r.directional.length=d,r.spot.length=p,r.rectArea.length=m,r.point.length=f,r.hemi.length=h,r.sunShadow.length=l,r.sunShadowMap.length=l,r.sunShadowMatrix.length=u,r.sunShadowCascade.length=u,r.directionalShadow.length=g,r.directionalShadowMap.length=g,r.directionalShadowMatrix.length=g,r.pointShadow.length=_,r.pointShadowMap.length=_,r.pointShadowMatrix.length=_,r.spotShadow.length=v,r.spotShadowMap.length=v,r.spotLightMatrix.length=v+y-b,r.spotLightMap.length=y,r.numSpotLightShadowsWithMaps=b,r.numLightProbes=x,S.sunLength=c,S.directionalLength=d,S.pointLength=f,S.spotLength=p,S.rectAreaLength=m,S.hemiLength=h,S.numSunShadows=l,S.numDirectionalShadows=g,S.numPointShadows=_,S.numSpotShadows=v,S.numSpotMaps=y,S.numLightProbes=x,r.version=td++)},setupView:function(e,t){let n=0,s=0,c=0,l=0,u=0,d=0,f=t.matrixWorldInverse;for(let t=0,p=e.length;t<p;t++){let p=e[t];if(p.isSunLight){let e=r.sun[n];e.direction.setFromMatrixPosition(p.matrixWorld),e.direction.transformDirection(f),n++}else if(p.isDirectionalLight){let e=r.directional[s];e.direction.setFromMatrixPosition(p.matrixWorld),i.setFromMatrixPosition(p.target.matrixWorld),e.direction.sub(i),e.direction.transformDirection(f),s++}else if(p.isSpotLight){let e=r.spot[l];e.position.setFromMatrixPosition(p.matrixWorld),e.position.applyMatrix4(f),e.direction.setFromMatrixPosition(p.matrixWorld),i.setFromMatrixPosition(p.target.matrixWorld),e.direction.sub(i),e.direction.transformDirection(f),l++}else if(p.isRectAreaLight){let e=r.rectArea[u];e.position.setFromMatrixPosition(p.matrixWorld),e.position.applyMatrix4(f),o.identity(),a.copy(p.matrixWorld),a.premultiply(f),o.extractRotation(a),e.halfWidth.set(p.width*.5,0,0),e.halfHeight.set(0,p.height*.5,0),e.halfWidth.applyMatrix4(o),e.halfHeight.applyMatrix4(o),u++}else if(p.isPointLight){let e=r.point[c];e.position.setFromMatrixPosition(p.matrixWorld),e.position.applyMatrix4(f),c++}else if(p.isHemisphereLight){let e=r.hemi[d];e.direction.setFromMatrixPosition(p.matrixWorld),e.direction.transformDirection(f),d++}}},state:r}}function id(e){let t=new rd(e),n=[],r=[],i=[],a={lightsArray:n,shadowsArray:r,lightProbeGridArray:i,camera:null,lights:t,transmissionRenderTarget:{},textureUnits:0};return{init:function(e){a.camera=e,n.length=0,r.length=0,i.length=0},state:a,setupLights:function(){t.setup(n),i.sort((e,t)=>e.priority-t.priority||e.id-t.id)},setupLightsView:function(e){t.setupView(n,e)},pushLight:function(e){e.isLightProbeGrid?i.push(e):n.push(e)},pushShadow:function(e){r.push(e)}}}function ad(e){let t=new WeakMap;return{get:function(n,r=0){let i=t.get(n),a;return i===void 0?(a=new id(e),t.set(n,[a])):r>=i.length?(a=new id(e),i.push(a)):a=i[r],a},dispose:function(){t=new WeakMap}}}var od=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,sd=`uniform sampler2D shadow_pass;
uniform vec2 resolution;
uniform float radius;
void main() {
	const float samples = float( VSM_SAMPLES );
	float mean = 0.0;
	float squared_mean = 0.0;
	float uvStride = samples <= 1.0 ? 0.0 : 2.0 / ( samples - 1.0 );
	float uvStart = samples <= 1.0 ? 0.0 : - 1.0;
	for ( float i = 0.0; i < samples; i ++ ) {
		float uvOffset = uvStart + i * uvStride;
		#ifdef HORIZONTAL_PASS
			vec2 distribution = texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( uvOffset, 0.0 ) * radius ) / resolution ).rg;
			mean += distribution.x;
			squared_mean += distribution.y * distribution.y + distribution.x * distribution.x;
		#else
			float depth = texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( 0.0, uvOffset ) * radius ) / resolution ).r;
			mean += depth;
			squared_mean += depth * depth;
		#endif
	}
	mean = mean / samples;
	squared_mean = squared_mean / samples;
	float std_dev = sqrt( max( 0.0, squared_mean - mean * mean ) );
	gl_FragColor = vec4( mean, std_dev, 0.0, 1.0 );
}`,cd=[new T(1,0,0),new T(-1,0,0),new T(0,1,0),new T(0,-1,0),new T(0,0,1),new T(0,0,-1)],ld=[new T(0,-1,0),new T(0,-1,0),new T(0,0,1),new T(0,0,-1),new T(0,-1,0),new T(0,-1,0)],ud=new S,dd=new T,fd=new T;function pd(e,t,n){let r=new te,i=new w,a=new w,o=new O,c=new oe,l=new I,u={},d=n.maxTextureSize,f={0:1,1:0,2:2},p=new ge({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new w},radius:{value:4}},vertexShader:od,fragmentShader:sd}),m=p.clone();m.defines.HORIZONTAL_PASS=1;let g=new ie;g.setAttribute(`position`,new _(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let b=new ln(g,p),x=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=1;let S=this.type;this.render=function(t,n,c){if(x.enabled===!1||x.autoUpdate===!1&&x.needsUpdate===!1||t.length===0)return;this.type===2&&(y(`WebGLShadowMap: PCFSoftShadowMap has been removed. Using PCFShadowMap instead.`),this.type=1);let l=e.getRenderTarget(),u=e.getActiveCubeFace(),f=e.getActiveMipmapLevel(),p=e.state;p.setBlending(0),p.buffers.depth.getReversed()===!0?p.buffers.color.setClear(0,0,0,0):p.buffers.color.setClear(1,1,1,1),p.buffers.depth.setTest(!0),p.setScissorTest(!1);let m=S!==this.type;m&&n.traverse(function(e){e.material&&(Array.isArray(e.material)?e.material.forEach(e=>e.needsUpdate=!0):e.material.needsUpdate=!0)});for(let l=0,u=t.length;l<u;l++){let u=t[l],f=u.shadow;if(f===void 0){y(`WebGLShadowMap:`,u,`has no shadow.`);continue}if(f.autoUpdate===!1&&f.needsUpdate===!1)continue;i.copy(f.mapSize);let g=f.getFrameExtents();i.multiply(g),a.copy(f.mapSize),(i.x>d||i.y>d)&&(i.x>d&&(a.x=Math.floor(d/g.x),i.x=a.x*g.x,f.mapSize.x=a.x),i.y>d&&(a.y=Math.floor(d/g.y),i.y=a.y*g.y,f.mapSize.y=a.y));let _=e.state.buffers.depth.getReversed();if(f.camera._reversedDepth=_,f.map===null||m===!0){if(f.map!==null&&(f.map.depthTexture!==null&&(f.map.depthTexture.dispose(),f.map.depthTexture=null),f.map.dispose()),this.type===3){if(u.isPointLight){y(`WebGLShadowMap: VSM shadow maps are not supported for PointLights. Use PCF or BasicShadowMap instead.`);continue}f.map=new h(i.x,i.y,{format:v,type:s,minFilter:j,magFilter:j,generateMipmaps:!1}),f.map.texture.name=u.name+`.shadowMap`,f.map.depthTexture=new W(i.x,i.y,ir),f.map.depthTexture.name=u.name+`.shadowMapDepth`,f.map.depthTexture.format=rt,f.map.depthTexture.compareFunction=null,f.map.depthTexture.minFilter=mn,f.map.depthTexture.magFilter=mn}else u.isPointLight?(f.map=new ti(i.x),f.map.depthTexture=new de(i.x,E)):(f.map=new h(i.x,i.y),f.map.depthTexture=new W(i.x,i.y,E)),f.map.depthTexture.name=u.name+`.shadowMap`,f.map.depthTexture.format=rt,this.type===1?(f.map.depthTexture.compareFunction=_?518:515,f.map.depthTexture.minFilter=j,f.map.depthTexture.magFilter=j):(f.map.depthTexture.compareFunction=null,f.map.depthTexture.minFilter=mn,f.map.depthTexture.magFilter=mn);f.camera.updateProjectionMatrix()}f.map.isWebGLCubeRenderTarget!==!0&&(f.map.width!==i.x||f.map.height!==i.y)&&f.map.setSize(i.x,i.y);let b=f.map.isWebGLCubeRenderTarget?6:f.getViewportCount();u.isPointLight!==!0&&f.updateMatrices(u,c);let x=f.camera.layers.mask&0xfffffffe?f.camera.layers:c.layers;for(let t=0;t<b;t++){let i=f.getCamera(t);if(u.isPointLight){let e=f.camera,n=f.matrix,r=u.distance||e.far;r!==e.far&&(e.far=r,e.updateProjectionMatrix()),dd.setFromMatrixPosition(u.matrixWorld),e.position.copy(dd),fd.copy(e.position),fd.add(cd[t]),e.up.copy(ld[t]),e.lookAt(fd),e.updateMatrixWorld(),n.makeTranslation(-dd.x,-dd.y,-dd.z),ud.multiplyMatrices(e.projectionMatrix,e.matrixWorldInverse),f._frustum.setFromProjectionMatrix(ud,e.coordinateSystem,e.reversedDepth)}if(f.map.isWebGLCubeRenderTarget)e.setRenderTarget(f.map,t),e.clear();else{t===0&&(e.setRenderTarget(f.map),e.clear());let n=f.getViewport(t);o.set(a.x*n.x,a.y*n.y,a.x*n.z,a.y*n.w),p.viewport(o)}r=f.getFrustum(t),D(n,c,i,u,x,this.type)}f.isPointLightShadow!==!0&&this.type===3&&C(f,c),f.needsUpdate=!1}S=this.type,x.needsUpdate=!1,e.setRenderTarget(l,u,f)};function C(n,r){let a=t.update(b);p.defines.VSM_SAMPLES!==n.blurSamples&&(p.defines.VSM_SAMPLES=n.blurSamples,m.defines.VSM_SAMPLES=n.blurSamples,p.needsUpdate=!0,m.needsUpdate=!0),n.mapPass===null?n.mapPass=new h(i.x,i.y,{format:v,type:s}):(n.mapPass.width!==n.map.width||n.mapPass.height!==n.map.height)&&n.mapPass.setSize(n.map.width,n.map.height),p.uniforms.shadow_pass.value=n.map.depthTexture,p.uniforms.resolution.value.set(n.map.width,n.map.height),p.uniforms.radius.value=n.radius,e.setRenderTarget(n.mapPass),e.clear(),e.renderBufferDirect(r,null,a,p,b,null),m.uniforms.shadow_pass.value=n.mapPass.texture,m.uniforms.resolution.value.set(n.map.width,n.map.height),m.uniforms.radius.value=n.radius,e.setRenderTarget(n.map),e.clear(),e.renderBufferDirect(r,null,a,m,b,null)}function T(t,n,r,i){let a=null,o=r.isPointLight===!0?t.customDistanceMaterial:t.customDepthMaterial;if(o!==void 0)a=o;else if(a=r.isPointLight===!0?l:c,e.localClippingEnabled&&n.clipShadows===!0&&Array.isArray(n.clippingPlanes)&&n.clippingPlanes.length!==0||n.displacementMap&&n.displacementScale!==0||n.alphaMap&&n.alphaTest>0||n.map&&n.alphaTest>0||n.alphaToCoverage===!0){let e=a.uuid,t=n.uuid,r=u[e];r===void 0&&(r={},u[e]=r);let i=r[t];i===void 0&&(i=a.clone(),r[t]=i,n.addEventListener(`dispose`,k)),a=i}if(a.visible=n.visible,a.wireframe=n.wireframe,i===3?a.side=n.shadowSide===null?n.side:n.shadowSide:a.side=n.shadowSide===null?f[n.side]:n.shadowSide,a.alphaMap=n.alphaMap,a.alphaTest=n.alphaToCoverage===!0?.5:n.alphaTest,a.map=n.map,a.clipShadows=n.clipShadows,a.clippingPlanes=n.clippingPlanes,a.clipIntersection=n.clipIntersection,a.displacementMap=n.displacementMap,a.displacementScale=n.displacementScale,a.displacementBias=n.displacementBias,a.wireframeLinewidth=n.wireframeLinewidth,a.linewidth=n.linewidth,r.isPointLight===!0&&a.isMeshDistanceMaterial===!0){let t=e.properties.get(a);t.light=r}return a}function D(n,i,a,o,s,c){if(n.visible===!1)return;if(n.layers.test(s)&&(n.isMesh||n.isLine||n.isPoints)&&(n.castShadow||n.receiveShadow&&c===3)&&(!n.frustumCulled||n.intersectsFrustum(r))){n.modelViewMatrix.multiplyMatrices(a.matrixWorldInverse,n.matrixWorld);let r=t.update(n),s=n.material;if(Array.isArray(s)){let t=r.groups;for(let l=0,u=t.length;l<u;l++){let u=t[l],d=s[u.materialIndex];if(d&&d.visible){let t=T(n,d,o,c);n.onBeforeShadow(e,n,i,a,r,t,u),e.renderBufferDirect(a,null,r,t,n,u),n.onAfterShadow(e,n,i,a,r,t,u)}}}else if(s.visible){let t=T(n,s,o,c);n.onBeforeShadow(e,n,i,a,r,t,null),e.renderBufferDirect(a,null,r,t,n,null),n.onAfterShadow(e,n,i,a,r,t,null)}}let l=n.children;for(let e=0,t=l.length;e<t;e++)D(l[e],i,a,o,s,c)}function k(e){e.target.removeEventListener(`dispose`,k);for(let t in u){let n=u[t],r=e.target.uuid;r in n&&(n[r].dispose(),delete n[r])}}}function md(e,t){let n=new function(){let t=!1,n=new O,r=null,i=new O(0,0,0,0);return{setMask:function(n){r!==n&&!t&&(e.colorMask(n,n,n,n),r=n)},setLocked:function(e){t=e},setClear:function(t,r,a,o,s){s===!0&&(t*=o,r*=o,a*=o),n.set(t,r,a,o),i.equals(n)===!1&&(e.clearColor(t,r,a,o),i.copy(n))},reset:function(){t=!1,r=null,i.set(-1,0,0,0)}}},r=new function(){let n=!1,r=!1,i=null,a=null,o=null;return{setReversed:function(e){if(r!==e){let n=t.get(`EXT_clip_control`);e?n.clipControlEXT(n.LOWER_LEFT_EXT,n.ZERO_TO_ONE_EXT):n.clipControlEXT(n.LOWER_LEFT_EXT,n.NEGATIVE_ONE_TO_ONE_EXT),r=e;let i=o;o=null,this.setClear(i)}},getReversed:function(){return r},setTest:function(t){t?L(e.DEPTH_TEST):oe(e.DEPTH_TEST)},setMask:function(t){i!==t&&!n&&(e.depthMask(t),i=t)},setFunc:function(t){if(r&&(t=at[t]),a!==t){switch(t){case 0:e.depthFunc(e.NEVER);break;case 1:e.depthFunc(e.ALWAYS);break;case 2:e.depthFunc(e.LESS);break;case 3:e.depthFunc(e.LEQUAL);break;case 4:e.depthFunc(e.EQUAL);break;case 5:e.depthFunc(e.GEQUAL);break;case 6:e.depthFunc(e.GREATER);break;case 7:e.depthFunc(e.NOTEQUAL);break;default:e.depthFunc(e.LEQUAL)}a=t}},setLocked:function(e){n=e},setClear:function(t){o!==t&&(o=t,r&&(t=1-t),e.clearDepth(t))},reset:function(){n=!1,i=null,a=null,o=null,r=!1}}},i=new function(){let t=!1,n=null,r=null,i=null,a=null,o=null,s=null,c=null,l=null;return{setTest:function(n){t||(n?L(e.STENCIL_TEST):oe(e.STENCIL_TEST))},setMask:function(r){n!==r&&!t&&(e.stencilMask(r),n=r)},setFunc:function(t,n,o){(r!==t||i!==n||a!==o)&&(e.stencilFunc(t,n,o),r=t,i=n,a=o)},setOp:function(t,n,r){(o!==t||s!==n||c!==r)&&(e.stencilOp(t,n,r),o=t,s=n,c=r)},setLocked:function(e){t=e},setClear:function(t){l!==t&&(e.clearStencil(t),l=t)},reset:function(){t=!1,n=null,r=null,i=null,a=null,o=null,s=null,c=null,l=null}}},a={},o=new WeakMap,s={},c={},l={},u=new WeakMap,d=[],f=null,p=!1,m=null,h=null,g=null,_=null,v=null,y=null,b=null,x=new G(0,0,0),S=0,C=!1,w=null,T=null,E=null,D=null,k=null,ee=e.getParameter(e.MAX_COMBINED_TEXTURE_IMAGE_UNITS),A=!1,j=0,te=e.getParameter(e.VERSION);te.indexOf(`WebGL`)===-1?te.indexOf(`OpenGL ES`)!==-1&&(j=parseFloat(/^OpenGL ES (\d)/.exec(te)[1]),A=j>=2):(j=parseFloat(/^WebGL (\d)/.exec(te)[1]),A=j>=1);let M=null,P={},ne=e.getParameter(e.SCISSOR_BOX),re=e.getParameter(e.VIEWPORT),F=new O().fromArray(ne),I=new O().fromArray(re);function ie(t,n,r,i){let a=new Uint8Array(4),o=e.createTexture();e.bindTexture(t,o),e.texParameteri(t,e.TEXTURE_MIN_FILTER,e.NEAREST),e.texParameteri(t,e.TEXTURE_MAG_FILTER,e.NEAREST);for(let o=0;o<r;o++)t===e.TEXTURE_3D||t===e.TEXTURE_2D_ARRAY?e.texImage3D(n,0,e.RGBA,1,1,i,0,e.RGBA,e.UNSIGNED_BYTE,a):e.texImage2D(n+o,0,e.RGBA,1,1,0,e.RGBA,e.UNSIGNED_BYTE,a);return o}let ae={};ae[e.TEXTURE_2D]=ie(e.TEXTURE_2D,e.TEXTURE_2D,1),ae[e.TEXTURE_CUBE_MAP]=ie(e.TEXTURE_CUBE_MAP,e.TEXTURE_CUBE_MAP_POSITIVE_X,6),ae[e.TEXTURE_2D_ARRAY]=ie(e.TEXTURE_2D_ARRAY,e.TEXTURE_2D_ARRAY,1,1),ae[e.TEXTURE_3D]=ie(e.TEXTURE_3D,e.TEXTURE_3D,1,1),n.setClear(0,0,0,1),r.setClear(1),i.setClear(0),L(e.DEPTH_TEST),r.setFunc(3),ue(!1),de(1),L(e.CULL_FACE),le(0);function L(t){s[t]!==!0&&(e.enable(t),s[t]=!0)}function oe(t){s[t]!==!1&&(e.disable(t),s[t]=!1)}let se={100:e.FUNC_ADD,101:e.FUNC_SUBTRACT,102:e.FUNC_REVERSE_SUBTRACT};se[103]=e.MIN,se[104]=e.MAX;let ce={200:e.ZERO,201:e.ONE,202:e.SRC_COLOR,204:e.SRC_ALPHA,210:e.SRC_ALPHA_SATURATE,208:e.DST_COLOR,206:e.DST_ALPHA,203:e.ONE_MINUS_SRC_COLOR,205:e.ONE_MINUS_SRC_ALPHA,209:e.ONE_MINUS_DST_COLOR,207:e.ONE_MINUS_DST_ALPHA,211:e.CONSTANT_COLOR,212:e.ONE_MINUS_CONSTANT_COLOR,213:e.CONSTANT_ALPHA,214:e.ONE_MINUS_CONSTANT_ALPHA};function le(t,n,r,i,a,o,s,c,l,u){if(t===0)p===!0&&(oe(e.BLEND),p=!1);else if(p===!1&&(L(e.BLEND),p=!0),t!==5){if(t!==m||u!==C){if((h!==100||v!==100)&&(e.blendEquation(e.FUNC_ADD),h=100,v=100),u)switch(t){case 1:e.blendFuncSeparate(e.ONE,e.ONE_MINUS_SRC_ALPHA,e.ONE,e.ONE_MINUS_SRC_ALPHA);break;case 2:e.blendFunc(e.ONE,e.ONE);break;case 3:e.blendFuncSeparate(e.ZERO,e.ONE_MINUS_SRC_COLOR,e.ZERO,e.ONE);break;case 4:e.blendFuncSeparate(e.DST_COLOR,e.ONE_MINUS_SRC_ALPHA,e.ZERO,e.ONE);break;default:N(`WebGLState: Invalid blending: `,t)}else switch(t){case 1:e.blendFuncSeparate(e.SRC_ALPHA,e.ONE_MINUS_SRC_ALPHA,e.ONE,e.ONE_MINUS_SRC_ALPHA);break;case 2:e.blendFuncSeparate(e.SRC_ALPHA,e.ONE,e.ONE,e.ONE);break;case 3:N(`WebGLState: SubtractiveBlending requires material.premultipliedAlpha = true`);break;case 4:N(`WebGLState: MultiplyBlending requires material.premultipliedAlpha = true`);break;default:N(`WebGLState: Invalid blending: `,t)}g=null,_=null,y=null,b=null,x.set(0,0,0),S=0,m=t,C=u}}else a||=n,o||=r,s||=i,(n!==h||a!==v)&&(e.blendEquationSeparate(se[n],se[a]),h=n,v=a),(r!==g||i!==_||o!==y||s!==b)&&(e.blendFuncSeparate(ce[r],ce[i],ce[o],ce[s]),g=r,_=i,y=o,b=s),(c.equals(x)===!1||l!==S)&&(e.blendColor(c.r,c.g,c.b,l),x.copy(c),S=l),m=t,C=!1}function ue(t){w!==t&&(t?e.frontFace(e.CW):e.frontFace(e.CCW),w=t)}function de(t){t===0?oe(e.CULL_FACE):(L(e.CULL_FACE),t!==T&&(t===1?e.cullFace(e.BACK):t===2?e.cullFace(e.FRONT):e.cullFace(e.FRONT_AND_BACK))),T=t}function R(t,n,i){t?(L(e.POLYGON_OFFSET_FILL),(D!==n||k!==i)&&(D=n,k=i,r.getReversed()&&(n=-n,i=-i),e.polygonOffset(n,i))):oe(e.POLYGON_OFFSET_FILL)}return{buffers:{color:n,depth:r,stencil:i},enable:L,disable:oe,bindFramebuffer:function(t,n){return l[t]!==n&&(e.bindFramebuffer(t,n),l[t]=n,t===e.DRAW_FRAMEBUFFER&&(l[e.FRAMEBUFFER]=n),t===e.FRAMEBUFFER&&(l[e.DRAW_FRAMEBUFFER]=n),!0)},drawBuffers:function(t,n){let r=d,i=!1;if(t){(r=u.get(n))===void 0&&(r=[],u.set(n,r));let a=t.textures;if(r.length!==a.length||r[0]!==e.COLOR_ATTACHMENT0){for(let t=0,n=a.length;t<n;t++)r[t]=e.COLOR_ATTACHMENT0+t;r.length=a.length,i=!0}}else r[0]!==e.BACK&&(r[0]=e.BACK,i=!0);i&&e.drawBuffers(r)},useProgram:function(t){return f!==t&&(e.useProgram(t),f=t,!0)},setBlending:le,setMaterial:function(t,a){t.side===2?oe(e.CULL_FACE):L(e.CULL_FACE);let o=t.side===1;a&&(o=!o),ue(o),t.blending===1&&t.transparent===!1?le(0):le(t.blending,t.blendEquation,t.blendSrc,t.blendDst,t.blendEquationAlpha,t.blendSrcAlpha,t.blendDstAlpha,t.blendColor,t.blendAlpha,t.premultipliedAlpha),r.setFunc(t.depthFunc),r.setTest(t.depthTest),r.setMask(t.depthWrite),n.setMask(t.colorWrite);let s=t.stencilWrite;i.setTest(s),s&&(i.setMask(t.stencilWriteMask),i.setFunc(t.stencilFunc,t.stencilRef,t.stencilFuncMask),i.setOp(t.stencilFail,t.stencilZFail,t.stencilZPass)),R(t.polygonOffset,t.polygonOffsetFactor,t.polygonOffsetUnits),t.alphaToCoverage===!0?L(e.SAMPLE_ALPHA_TO_COVERAGE):oe(e.SAMPLE_ALPHA_TO_COVERAGE)},setFlipSided:ue,setCullFace:de,setLineWidth:function(t){t!==E&&(A&&e.lineWidth(t),E=t)},setPolygonOffset:R,setScissorTest:function(t){t?L(e.SCISSOR_TEST):oe(e.SCISSOR_TEST)},activeTexture:function(t){t===void 0&&(t=e.TEXTURE0+ee-1),M!==t&&(e.activeTexture(t),M=t)},bindTexture:function(t,n,r){r===void 0&&(r=M===null?e.TEXTURE0+ee-1:M);let i=P[r];i===void 0&&(i={type:void 0,texture:void 0},P[r]=i),(i.type!==t||i.texture!==n)&&(M!==r&&(e.activeTexture(r),M=r),e.bindTexture(t,n||ae[t]),i.type=t,i.texture=n)},unbindTexture:function(){let t=P[M];t!==void 0&&t.type!==void 0&&(e.bindTexture(t.type,null),t.type=void 0,t.texture=void 0)},compressedTexImage2D:function(){try{e.compressedTexImage2D(...arguments)}catch(e){N(`WebGLState:`,e)}},compressedTexImage3D:function(){try{e.compressedTexImage3D(...arguments)}catch(e){N(`WebGLState:`,e)}},texImage2D:function(){try{e.texImage2D(...arguments)}catch(e){N(`WebGLState:`,e)}},texImage3D:function(){try{e.texImage3D(...arguments)}catch(e){N(`WebGLState:`,e)}},pixelStorei:function(t,n){c[t]!==n&&(e.pixelStorei(t,n),c[t]=n)},getParameter:function(t){return c[t]===void 0?e.getParameter(t):c[t]},updateUBOMapping:function(t,n){let r=o.get(n);r===void 0&&(r=new WeakMap,o.set(n,r));let i=r.get(t);i===void 0&&(i=e.getUniformBlockIndex(n,t.name),e.uniformBlockBinding(n,i,i),r.set(t,i))},uniformBlockBinding:function(t,n,r){let i=o.get(n).get(t);a[i]!==r&&(e.bindBufferBase(e.UNIFORM_BUFFER,i,r),a[i]=r)},texStorage2D:function(){try{e.texStorage2D(...arguments)}catch(e){N(`WebGLState:`,e)}},texStorage3D:function(){try{e.texStorage3D(...arguments)}catch(e){N(`WebGLState:`,e)}},texSubImage2D:function(){try{e.texSubImage2D(...arguments)}catch(e){N(`WebGLState:`,e)}},texSubImage3D:function(){try{e.texSubImage3D(...arguments)}catch(e){N(`WebGLState:`,e)}},compressedTexSubImage2D:function(){try{e.compressedTexSubImage2D(...arguments)}catch(e){N(`WebGLState:`,e)}},compressedTexSubImage3D:function(){try{e.compressedTexSubImage3D(...arguments)}catch(e){N(`WebGLState:`,e)}},scissor:function(t){F.equals(t)===!1&&(e.scissor(t.x,t.y,t.z,t.w),F.copy(t))},viewport:function(t){I.equals(t)===!1&&(e.viewport(t.x,t.y,t.z,t.w),I.copy(t))},reset:function(){e.disable(e.BLEND),e.disable(e.CULL_FACE),e.disable(e.DEPTH_TEST),e.disable(e.POLYGON_OFFSET_FILL),e.disable(e.SCISSOR_TEST),e.disable(e.STENCIL_TEST),e.disable(e.SAMPLE_ALPHA_TO_COVERAGE),e.blendEquation(e.FUNC_ADD),e.blendFunc(e.ONE,e.ZERO),e.blendFuncSeparate(e.ONE,e.ZERO,e.ONE,e.ZERO),e.blendColor(0,0,0,0),e.colorMask(!0,!0,!0,!0),e.clearColor(0,0,0,0),e.depthMask(!0),e.depthFunc(e.LESS),r.setReversed(!1),e.clearDepth(1),e.stencilMask(0xffffffff),e.stencilFunc(e.ALWAYS,0,0xffffffff),e.stencilOp(e.KEEP,e.KEEP,e.KEEP),e.clearStencil(0),e.cullFace(e.BACK),e.frontFace(e.CCW),e.polygonOffset(0,0),e.activeTexture(e.TEXTURE0),e.bindFramebuffer(e.FRAMEBUFFER,null),e.bindFramebuffer(e.DRAW_FRAMEBUFFER,null),e.bindFramebuffer(e.READ_FRAMEBUFFER,null),e.useProgram(null),e.lineWidth(1),e.scissor(0,0,e.canvas.width,e.canvas.height),e.viewport(0,0,e.canvas.width,e.canvas.height),e.pixelStorei(e.PACK_ALIGNMENT,4),e.pixelStorei(e.UNPACK_ALIGNMENT,4),e.pixelStorei(e.UNPACK_FLIP_Y_WEBGL,!1),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),e.pixelStorei(e.UNPACK_COLORSPACE_CONVERSION_WEBGL,e.BROWSER_DEFAULT_WEBGL),e.pixelStorei(e.PACK_ROW_LENGTH,0),e.pixelStorei(e.PACK_SKIP_PIXELS,0),e.pixelStorei(e.PACK_SKIP_ROWS,0),e.pixelStorei(e.UNPACK_ROW_LENGTH,0),e.pixelStorei(e.UNPACK_IMAGE_HEIGHT,0),e.pixelStorei(e.UNPACK_SKIP_PIXELS,0),e.pixelStorei(e.UNPACK_SKIP_ROWS,0),e.pixelStorei(e.UNPACK_SKIP_IMAGES,0),s={},c={},M=null,P={},l={},a={},u=new WeakMap,d=[],f=null,p=!1,m=null,h=null,g=null,_=null,v=null,y=null,b=null,x=new G(0,0,0),S=0,C=!1,w=null,T=null,E=null,D=null,k=null,F.set(0,0,e.canvas.width,e.canvas.height),I.set(0,0,e.canvas.width,e.canvas.height),n.reset(),r.reset(),i.reset()}}}function hd(t,n,a,o,s,c,l){let u=n.has(`WEBGL_multisampled_render_to_texture`)?n.get(`WEBGL_multisampled_render_to_texture`):null,d=typeof navigator>`u`?!1:/OculusBrowser/g.test(navigator.userAgent),f=new w,p=new WeakMap,h=new Set,g,_=new WeakMap,v=new Set,b=new FinalizationRegistry(e=>v.delete(e)),x=!1;try{x=typeof OffscreenCanvas<`u`&&new OffscreenCanvas(1,1).getContext(`2d`)!==null}catch{}function S(e,t){return x?new OffscreenCanvas(e,t):r(`canvas`)}function C(e,t,n){let r=1,i=ut(e);if((i.width>n||i.height>n)&&(r=n/Math.max(i.width,i.height)),r<1){if(typeof HTMLImageElement<`u`&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<`u`&&e instanceof HTMLCanvasElement||typeof ImageBitmap<`u`&&e instanceof ImageBitmap||typeof VideoFrame<`u`&&e instanceof VideoFrame){let n=Math.floor(r*i.width),a=Math.floor(r*i.height);g===void 0&&(g=S(n,a));let o=t?S(n,a):g;return o.width=n,o.height=a,o.getContext(`2d`).drawImage(e,0,0,n,a),y(`WebGLRenderer: Texture has been resized from (`+i.width+`x`+i.height+`) to (`+n+`x`+a+`).`),o}return`data`in e&&y(`WebGLRenderer: Image in DataTexture is too big (`+i.width+`x`+i.height+`).`),e}return e}function T(e){return e.generateMipmaps}function E(e){t.generateMipmap(e)}function D(e){return e.isWebGLCubeRenderTarget?t.TEXTURE_CUBE_MAP:e.isWebGL3DRenderTarget?t.TEXTURE_3D:e.isWebGLArrayRenderTarget||e.isCompressedArrayTexture?t.TEXTURE_2D_ARRAY:t.TEXTURE_2D}function O(e,r,i,a,o,s=!1){if(e!==null){if(t[e]!==void 0)return t[e];y(`WebGLRenderer: Attempt to use non-existing WebGL internal format '`+e+`'`)}let c;a&&((c=n.get(`EXT_texture_norm16`))||y(`WebGLRenderer: Unable to use normalized textures without EXT_texture_norm16 extension`));let l=r;if(r===t.RED&&(i===t.FLOAT&&(l=t.R32F),i===t.HALF_FLOAT&&(l=t.R16F),i===t.UNSIGNED_BYTE&&(l=t.R8),i===t.UNSIGNED_SHORT&&c&&(l=c.R16_EXT),i===t.SHORT&&c&&(l=c.R16_SNORM_EXT)),r===t.RED_INTEGER&&(i===t.UNSIGNED_BYTE&&(l=t.R8UI),i===t.UNSIGNED_SHORT&&(l=t.R16UI),i===t.UNSIGNED_INT&&(l=t.R32UI),i===t.BYTE&&(l=t.R8I),i===t.SHORT&&(l=t.R16I),i===t.INT&&(l=t.R32I)),r===t.RG&&(i===t.FLOAT&&(l=t.RG32F),i===t.HALF_FLOAT&&(l=t.RG16F),i===t.UNSIGNED_BYTE&&(l=t.RG8),i===t.UNSIGNED_SHORT&&c&&(l=c.RG16_EXT),i===t.SHORT&&c&&(l=c.RG16_SNORM_EXT)),r===t.RG_INTEGER&&(i===t.UNSIGNED_BYTE&&(l=t.RG8UI),i===t.UNSIGNED_SHORT&&(l=t.RG16UI),i===t.UNSIGNED_INT&&(l=t.RG32UI),i===t.BYTE&&(l=t.RG8I),i===t.SHORT&&(l=t.RG16I),i===t.INT&&(l=t.RG32I)),r===t.RGB_INTEGER&&(i===t.UNSIGNED_BYTE&&(l=t.RGB8UI),i===t.UNSIGNED_SHORT&&(l=t.RGB16UI),i===t.UNSIGNED_INT&&(l=t.RGB32UI),i===t.BYTE&&(l=t.RGB8I),i===t.SHORT&&(l=t.RGB16I),i===t.INT&&(l=t.RGB32I)),r===t.RGBA_INTEGER&&(i===t.UNSIGNED_BYTE&&(l=t.RGBA8UI),i===t.UNSIGNED_SHORT&&(l=t.RGBA16UI),i===t.UNSIGNED_INT&&(l=t.RGBA32UI),i===t.BYTE&&(l=t.RGBA8I),i===t.SHORT&&(l=t.RGBA16I),i===t.INT&&(l=t.RGBA32I)),r===t.RGB&&(i===t.UNSIGNED_SHORT&&c&&(l=c.RGB16_EXT),i===t.SHORT&&c&&(l=c.RGB16_SNORM_EXT),i===t.UNSIGNED_INT_5_9_9_9_REV&&(l=t.RGB9_E5),i===t.UNSIGNED_INT_10F_11F_11F_REV&&(l=t.R11F_G11F_B10F)),r===t.RGBA){let e=s?m:B.getTransfer(o);i===t.FLOAT&&(l=t.RGBA32F),i===t.HALF_FLOAT&&(l=t.RGBA16F),i===t.UNSIGNED_BYTE&&(l=e===`srgb`?t.SRGB8_ALPHA8:t.RGBA8),i===t.UNSIGNED_SHORT&&c&&(l=c.RGBA16_EXT),i===t.SHORT&&c&&(l=c.RGBA16_SNORM_EXT),i===t.UNSIGNED_SHORT_4_4_4_4&&(l=t.RGBA4),i===t.UNSIGNED_SHORT_5_5_5_1&&(l=t.RGB5_A1)}return(l===t.R16F||l===t.R32F||l===t.RG16F||l===t.RG32F||l===t.RGBA16F||l===t.RGBA32F)&&n.get(`EXT_color_buffer_float`),l}function k(e,n){let r;return e?n===null||n===1014||n===1020?r=t.DEPTH24_STENCIL8:n===1015?r=t.DEPTH32F_STENCIL8:n===1012&&(r=t.DEPTH24_STENCIL8,y(`DepthTexture: 16 bit depth attachment is not supported with stencil. Using 24-bit attachment.`)):n===null||n===1014||n===1020?r=t.DEPTH_COMPONENT24:n===1015?r=t.DEPTH_COMPONENT32F:n===1012&&(r=t.DEPTH_COMPONENT16),r}function ee(e,t){return T(e)===!0||e.isFramebufferTexture&&e.minFilter!==1003&&e.minFilter!==1006?Math.log2(Math.max(t.width,t.height))+1:e.mipmaps.length>0?e.mipmaps.length:e.isCompressedTexture&&Array.isArray(e.image)?t.mipmaps.length:1}function A(e){let t=new WeakRef(e);o.get(e).__ref=t,v.add(t),b.register(e,t,t)}function te(e){let t=o.get(e).__ref;t!==void 0&&(v.delete(t),b.unregister(t))}function P(e){re(e.target)}function ne(e){F(e.target)}function re(e){e.removeEventListener(`dispose`,P),te(e),I(e),e.isVideoTexture&&p.delete(e),e.isHTMLTexture&&h.delete(e)}function F(e){e.removeEventListener(`dispose`,ne),te(e),ae(e)}function I(e){let t=o.get(e);if(t.__webglInit===void 0)return;let n=e.source,r=_.get(n);if(r){let i=r[t.__cacheKey];i.usedTimes--,i.usedTimes===0&&ie(e),Object.keys(r).length===0&&_.delete(n)}o.remove(e)}function ie(e){let n=o.get(e);t.deleteTexture(n.__webglTexture);let r=e.source,i=_.get(r);delete i[n.__cacheKey],l.memory.textures--}function ae(e){let n=o.get(e);n.__depthDisposeCallback&&n.__depthDisposeCallback();let r=e.depthTexture;if(r&&r.renderTarget===e&&re(r),e.isWebGLCubeRenderTarget)for(let e=0;e<6;e++){if(Array.isArray(n.__webglFramebuffer[e]))for(let r=0;r<n.__webglFramebuffer[e].length;r++)t.deleteFramebuffer(n.__webglFramebuffer[e][r]);else t.deleteFramebuffer(n.__webglFramebuffer[e]);n.__webglDepthbuffer&&t.deleteRenderbuffer(n.__webglDepthbuffer[e])}else{if(Array.isArray(n.__webglFramebuffer))for(let e=0;e<n.__webglFramebuffer.length;e++)t.deleteFramebuffer(n.__webglFramebuffer[e]);else t.deleteFramebuffer(n.__webglFramebuffer);if(n.__webglDepthbuffer&&t.deleteRenderbuffer(n.__webglDepthbuffer),n.__webglMultisampledFramebuffer&&t.deleteFramebuffer(n.__webglMultisampledFramebuffer),n.__webglColorRenderbuffer)for(let e=0;e<n.__webglColorRenderbuffer.length;e++)n.__webglColorRenderbuffer[e]&&t.deleteRenderbuffer(n.__webglColorRenderbuffer[e]);n.__webglDepthRenderbuffer&&t.deleteRenderbuffer(n.__webglDepthRenderbuffer)}let i=e.textures;for(let e=0,n=i.length;e<n;e++){let n=o.get(i[e]);n.__webglTexture&&(t.deleteTexture(n.__webglTexture),l.memory.textures--),o.remove(i[e])}o.remove(e)}let L=0;function oe(e){let t=[];return t.push(e.wrapS),t.push(e.wrapT),t.push(e.wrapR||0),t.push(e.magFilter),t.push(e.minFilter),t.push(e.anisotropy),t.push(e.internalFormat),t.push(e.format),t.push(e.type),t.push(e.generateMipmaps),t.push(e.mipmapsAutoUpdate),t.push(e.premultiplyAlpha),t.push(e.flipY),t.push(e.unpackAlignment),t.push(e.colorSpace),t.join()}function se(e,n){let r=o.get(e);if(e.isVideoTexture&&function(e){let t=l.render.frame;p.get(e)!==t&&(p.set(e,t),e.update())}(e),e.isRenderTargetTexture===!1&&e.isExternalTexture!==!0&&e.version>0&&r.__version!==e.version){let t=e.image;if(t===null)y(`WebGLRenderer: Texture marked for update but no image data found.`);else if(t.complete===!1)y(`WebGLRenderer: Texture marked for update but image is incomplete`);else{he(r,e,n);return}}else e.isExternalTexture&&(r.__webglTexture=e.sourceTexture?e.sourceTexture:null);a.bindTexture(t.TEXTURE_2D,r.__webglTexture,t.TEXTURE0+n)}function ce(e,n){let r=o.get(e);e.version>0&&r.__version!==e.version?ge(r,e,n):a.bindTexture(t.TEXTURE_CUBE_MAP,r.__webglTexture,t.TEXTURE0+n)}let le={[e]:t.REPEAT,[ot]:t.CLAMP_TO_EDGE,[it]:t.MIRRORED_REPEAT},ue={[mn]:t.NEAREST,[dn]:t.NEAREST_MIPMAP_NEAREST,[z]:t.NEAREST_MIPMAP_LINEAR,[j]:t.LINEAR,[i]:t.LINEAR_MIPMAP_NEAREST,[sr]:t.LINEAR_MIPMAP_LINEAR},de={512:t.NEVER,519:t.ALWAYS,513:t.LESS,515:t.LEQUAL,514:t.EQUAL,518:t.GEQUAL,516:t.GREATER,517:t.NOTEQUAL};function R(e,r){if(r.type===1015&&n.has(`OES_texture_float_linear`)===!1&&(r.magFilter===1006||r.magFilter===1007||r.magFilter===1005||r.magFilter===1008||r.minFilter===1006||r.minFilter===1007||r.minFilter===1005||r.minFilter===1008)&&y(`WebGLRenderer: Unable to use linear filtering with floating point textures. OES_texture_float_linear not supported on this device.`),t.texParameteri(e,t.TEXTURE_WRAP_S,le[r.wrapS]),t.texParameteri(e,t.TEXTURE_WRAP_T,le[r.wrapT]),(e===t.TEXTURE_3D||e===t.TEXTURE_2D_ARRAY)&&t.texParameteri(e,t.TEXTURE_WRAP_R,le[r.wrapR]),t.texParameteri(e,t.TEXTURE_MAG_FILTER,ue[r.magFilter]),t.texParameteri(e,t.TEXTURE_MIN_FILTER,ue[r.minFilter]),r.compareFunction&&(t.texParameteri(e,t.TEXTURE_COMPARE_MODE,t.COMPARE_REF_TO_TEXTURE),t.texParameteri(e,t.TEXTURE_COMPARE_FUNC,de[r.compareFunction])),n.has(`EXT_texture_filter_anisotropic`)===!0){if(r.magFilter===1003||r.minFilter!==1005&&r.minFilter!==1008||r.type===1015&&n.has(`OES_texture_float_linear`)===!1)return;if(r.anisotropy>1||o.get(r).__currentAnisotropy){let i=n.get(`EXT_texture_filter_anisotropic`);t.texParameterf(e,i.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(r.anisotropy,s.getMaxAnisotropy())),o.get(r).__currentAnisotropy=r.anisotropy}}}function fe(e,n){let r=!1;e.__webglInit===void 0&&(e.__webglInit=!0,n.addEventListener(`dispose`,P),A(n));let i=n.source,a=_.get(i);a===void 0&&(a={},_.set(i,a));let o=oe(n);if(o!==e.__cacheKey){a[o]===void 0&&(a[o]={texture:t.createTexture(),usedTimes:0},l.memory.textures++,r=!0),a[o].usedTimes++;let i=a[e.__cacheKey];i!==void 0&&(a[e.__cacheKey].usedTimes--,i.usedTimes===0&&ie(n)),e.__cacheKey=o,e.__webglTexture=a[o].texture}return r}function pe(e,t,n){return Math.floor(Math.floor(e/n)/t)}function me(e,n,r,i){let o=e.updateRanges;if(o.length===0)a.texSubImage2D(t.TEXTURE_2D,0,0,0,n.width,n.height,r,i,n.data);else{o.sort((e,t)=>e.start-t.start);let s=0;for(let e=1;e<o.length;e++){let t=o[s],r=o[e],i=t.start+t.count,a=pe(r.start,n.width,4),c=pe(t.start,n.width,4);r.start<=i+1&&a===c&&pe(r.start+r.count-1,n.width,4)===a?t.count=Math.max(t.count,r.start+r.count-t.start):(++s,o[s]=r)}o.length=s+1;let c=a.getParameter(t.UNPACK_ROW_LENGTH),l=a.getParameter(t.UNPACK_SKIP_PIXELS),u=a.getParameter(t.UNPACK_SKIP_ROWS);a.pixelStorei(t.UNPACK_ROW_LENGTH,n.width);for(let e=0,s=o.length;e<s;e++){let s=o[e],c=Math.floor(s.start/4),l=Math.ceil(s.count/4),u=c%n.width,d=Math.floor(c/n.width),f=l;a.pixelStorei(t.UNPACK_SKIP_PIXELS,u),a.pixelStorei(t.UNPACK_SKIP_ROWS,d),a.texSubImage2D(t.TEXTURE_2D,0,u,d,f,1,r,i,n.data)}e.clearUpdateRanges(),a.pixelStorei(t.UNPACK_ROW_LENGTH,c),a.pixelStorei(t.UNPACK_SKIP_PIXELS,l),a.pixelStorei(t.UNPACK_SKIP_ROWS,u)}}function he(e,n,r){let i=t.TEXTURE_2D;(n.isDataArrayTexture||n.isCompressedArrayTexture)&&(i=t.TEXTURE_2D_ARRAY),n.isData3DTexture&&(i=t.TEXTURE_3D);let l=fe(e,n),u=n.source;a.bindTexture(i,e.__webglTexture,t.TEXTURE0+r);let d=o.get(u);if(u.version!==d.__version||l===!0){if(a.activeTexture(t.TEXTURE0+r),!(typeof ImageBitmap<`u`&&n.image instanceof ImageBitmap)){let e=B.getPrimaries(B.workingColorSpace),r=n.colorSpace===``?null:B.getPrimaries(n.colorSpace),i=n.colorSpace===``||e===r?t.NONE:t.BROWSER_DEFAULT_WEBGL;a.pixelStorei(t.UNPACK_FLIP_Y_WEBGL,n.flipY),a.pixelStorei(t.UNPACK_PREMULTIPLY_ALPHA_WEBGL,n.premultiplyAlpha),a.pixelStorei(t.UNPACK_COLORSPACE_CONVERSION_WEBGL,i)}a.pixelStorei(t.UNPACK_ALIGNMENT,n.unpackAlignment);let e=C(n.image,!1,s.maxTextureSize);e=ct(n,e);let o=c.convert(n.format,n.colorSpace),f=c.convert(n.type),p=O(n.internalFormat,o,f,n.normalized,n.colorSpace,n.isVideoTexture);R(i,n);let m,g=n.mipmaps,_=n.isVideoTexture!==!0,v=d.__version===void 0||l===!0,b=u.dataReady,x=ee(n,e);if(n.isDepthTexture)p=k(n.format===lt,n.type),v&&(_?a.texStorage2D(t.TEXTURE_2D,1,p,e.width,e.height):a.texImage2D(t.TEXTURE_2D,0,p,e.width,e.height,0,o,f,null));else if(n.isDataTexture){if(g.length>0){_&&v&&a.texStorage2D(t.TEXTURE_2D,x,p,g[0].width,g[0].height);for(let e=0,n=g.length;e<n;e++)m=g[e],_?b&&a.texSubImage2D(t.TEXTURE_2D,e,0,0,m.width,m.height,o,f,m.data):a.texImage2D(t.TEXTURE_2D,e,p,m.width,m.height,0,o,f,m.data);n.generateMipmaps=!1}else _?(v&&a.texStorage2D(t.TEXTURE_2D,x,p,e.width,e.height),b&&me(n,e,o,f)):a.texImage2D(t.TEXTURE_2D,0,p,e.width,e.height,0,o,f,e.data)}else if(n.isCompressedTexture){if(n.isCompressedArrayTexture){_&&v&&a.texStorage3D(t.TEXTURE_2D_ARRAY,x,p,g[0].width,g[0].height,e.depth);for(let r=0,i=g.length;r<i;r++)if(m=g[r],n.format!==1023){if(o!==null){if(_){if(b){if(n.layerUpdates.size>0){let e=M(m.width,m.height,n.format,n.type);for(let i of n.layerUpdates){let n=m.data.subarray(i*e/m.data.BYTES_PER_ELEMENT,(i+1)*e/m.data.BYTES_PER_ELEMENT);a.compressedTexSubImage3D(t.TEXTURE_2D_ARRAY,r,0,0,i,m.width,m.height,1,o,n)}}else a.compressedTexSubImage3D(t.TEXTURE_2D_ARRAY,r,0,0,0,m.width,m.height,e.depth,o,m.data)}}else a.compressedTexImage3D(t.TEXTURE_2D_ARRAY,r,p,m.width,m.height,e.depth,0,m.data,0,0)}else y(`WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()`)}else _?b&&a.texSubImage3D(t.TEXTURE_2D_ARRAY,r,0,0,0,m.width,m.height,e.depth,o,f,m.data):a.texImage3D(t.TEXTURE_2D_ARRAY,r,p,m.width,m.height,e.depth,0,o,f,m.data);n.layerUpdates.size>0&&n.clearLayerUpdates()}else{_&&v&&a.texStorage2D(t.TEXTURE_2D,x,p,g[0].width,g[0].height);for(let e=0,r=g.length;e<r;e++)m=g[e],n.format===1023?_?b&&a.texSubImage2D(t.TEXTURE_2D,e,0,0,m.width,m.height,o,f,m.data):a.texImage2D(t.TEXTURE_2D,e,p,m.width,m.height,0,o,f,m.data):o===null?y(`WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()`):_?b&&a.compressedTexSubImage2D(t.TEXTURE_2D,e,0,0,m.width,m.height,o,m.data):a.compressedTexImage2D(t.TEXTURE_2D,e,p,m.width,m.height,0,m.data)}}else if(n.isDataArrayTexture){if(_){if(v&&a.texStorage3D(t.TEXTURE_2D_ARRAY,x,p,e.width,e.height,e.depth),b){if(n.layerUpdates.size>0){let r=M(e.width,e.height,n.format,n.type);for(let i of n.layerUpdates){let n=e.data.subarray(i*r/e.data.BYTES_PER_ELEMENT,(i+1)*r/e.data.BYTES_PER_ELEMENT);a.texSubImage3D(t.TEXTURE_2D_ARRAY,0,0,0,i,e.width,e.height,1,o,f,n)}n.clearLayerUpdates()}else a.texSubImage3D(t.TEXTURE_2D_ARRAY,0,0,0,0,e.width,e.height,e.depth,o,f,e.data)}}else a.texImage3D(t.TEXTURE_2D_ARRAY,0,p,e.width,e.height,e.depth,0,o,f,e.data)}else if(n.isData3DTexture)_?(v&&a.texStorage3D(t.TEXTURE_3D,x,p,e.width,e.height,e.depth),b&&a.texSubImage3D(t.TEXTURE_3D,0,0,0,0,e.width,e.height,e.depth,o,f,e.data)):a.texImage3D(t.TEXTURE_3D,0,p,e.width,e.height,e.depth,0,o,f,e.data);else if(n.isFramebufferTexture){if(v){if(_)a.texStorage2D(t.TEXTURE_2D,x,p,e.width,e.height);else{let n=e.width,r=e.height;for(let e=0;e<x;e++)a.texImage2D(t.TEXTURE_2D,e,p,n,r,0,o,f,null),n>>=1,r>>=1}}}else if(n.isHTMLTexture){if(`texElementImage2D`in t){let r=t.canvas;if(r.hasAttribute(`layoutsubtree`)||r.setAttribute(`layoutsubtree`,`true`),e.parentNode!==r){r.appendChild(e),h.add(n),r.onpaint=e=>{let t=e.changedElements;for(let e of h)t.includes(e.image)&&(e.needsUpdate=!0)},r.requestPaint();return}if(t.texElementImage2D.length===3)t.texElementImage2D(t.TEXTURE_2D,t.RGBA8,e);else{let n=t.RGBA,r=t.RGBA,i=t.UNSIGNED_BYTE;t.texElementImage2D(t.TEXTURE_2D,0,n,r,i,e)}t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE)}}else if(g.length>0){if(_&&v){let e=ut(g[0]);a.texStorage2D(t.TEXTURE_2D,x,p,e.width,e.height)}for(let e=0,n=g.length;e<n;e++)m=g[e],_?b&&a.texSubImage2D(t.TEXTURE_2D,e,0,0,o,f,m):a.texImage2D(t.TEXTURE_2D,e,p,o,f,m);n.generateMipmaps=!1}else if(_){if(v){let n=ut(e);a.texStorage2D(t.TEXTURE_2D,x,p,n.width,n.height)}b&&a.texSubImage2D(t.TEXTURE_2D,0,0,0,o,f,e)}else a.texImage2D(t.TEXTURE_2D,0,p,o,f,e);T(n)&&n.mipmapsAutoUpdate===!0&&E(i),d.__version=u.version,n.onUpdate&&n.onUpdate(n)}e.__version=n.version}function ge(e,n,r){if(n.image.length!==6)return;let i=fe(e,n),l=n.source;a.bindTexture(t.TEXTURE_CUBE_MAP,e.__webglTexture,t.TEXTURE0+r);let u=o.get(l);if(l.version!==u.__version||i===!0){a.activeTexture(t.TEXTURE0+r);let e=B.getPrimaries(B.workingColorSpace),o=n.colorSpace===``?null:B.getPrimaries(n.colorSpace),d=n.colorSpace===``||e===o?t.NONE:t.BROWSER_DEFAULT_WEBGL;a.pixelStorei(t.UNPACK_FLIP_Y_WEBGL,n.flipY),a.pixelStorei(t.UNPACK_PREMULTIPLY_ALPHA_WEBGL,n.premultiplyAlpha),a.pixelStorei(t.UNPACK_ALIGNMENT,n.unpackAlignment),a.pixelStorei(t.UNPACK_COLORSPACE_CONVERSION_WEBGL,d);let f=n.isCompressedTexture||n.image[0].isCompressedTexture,p=n.image[0]&&n.image[0].isDataTexture,m=[];for(let e=0;e<6;e++)!f&&!p?m[e]=C(n.image[e],!0,s.maxCubemapSize):m[e]=p?n.image[e].image:n.image[e],m[e]=ct(n,m[e]);let h=m[0],g=c.convert(n.format,n.colorSpace),_=c.convert(n.type),v=O(n.internalFormat,g,_,n.normalized,n.colorSpace),b=n.isVideoTexture!==!0,x=u.__version===void 0||i===!0,S=l.dataReady,w=ee(n,h),D;if(R(t.TEXTURE_CUBE_MAP,n),n.isDepthTexture){if(v=k(n.format===lt,n.type),x){if(b)a.texStorage2D(t.TEXTURE_CUBE_MAP,1,v,h.width,h.height);else for(let e=0;e<6;e++)a.texImage2D(t.TEXTURE_CUBE_MAP_POSITIVE_X+e,0,v,h.width,h.height,0,g,_,null)}}else if(f){b&&x&&a.texStorage2D(t.TEXTURE_CUBE_MAP,w,v,h.width,h.height);for(let e=0;e<6;e++){D=m[e].mipmaps;for(let r=0;r<D.length;r++){let i=D[r];n.format===1023?b?S&&a.texSubImage2D(t.TEXTURE_CUBE_MAP_POSITIVE_X+e,r,0,0,i.width,i.height,g,_,i.data):a.texImage2D(t.TEXTURE_CUBE_MAP_POSITIVE_X+e,r,v,i.width,i.height,0,g,_,i.data):g===null?y(`WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()`):b?S&&a.compressedTexSubImage2D(t.TEXTURE_CUBE_MAP_POSITIVE_X+e,r,0,0,i.width,i.height,g,i.data):a.compressedTexImage2D(t.TEXTURE_CUBE_MAP_POSITIVE_X+e,r,v,i.width,i.height,0,i.data)}}}else{if(D=n.mipmaps,b&&x){D.length>0&&w++;let e=ut(m[0]);a.texStorage2D(t.TEXTURE_CUBE_MAP,w,v,e.width,e.height)}for(let e=0;e<6;e++)if(p){b?S&&a.texSubImage2D(t.TEXTURE_CUBE_MAP_POSITIVE_X+e,0,0,0,m[e].width,m[e].height,g,_,m[e].data):a.texImage2D(t.TEXTURE_CUBE_MAP_POSITIVE_X+e,0,v,m[e].width,m[e].height,0,g,_,m[e].data);for(let n=0;n<D.length;n++){let r=D[n].image[e].image;b?S&&a.texSubImage2D(t.TEXTURE_CUBE_MAP_POSITIVE_X+e,n+1,0,0,r.width,r.height,g,_,r.data):a.texImage2D(t.TEXTURE_CUBE_MAP_POSITIVE_X+e,n+1,v,r.width,r.height,0,g,_,r.data)}}else{b?S&&a.texSubImage2D(t.TEXTURE_CUBE_MAP_POSITIVE_X+e,0,0,0,g,_,m[e]):a.texImage2D(t.TEXTURE_CUBE_MAP_POSITIVE_X+e,0,v,g,_,m[e]);for(let n=0;n<D.length;n++){let r=D[n];b?S&&a.texSubImage2D(t.TEXTURE_CUBE_MAP_POSITIVE_X+e,n+1,0,0,g,_,r.image[e]):a.texImage2D(t.TEXTURE_CUBE_MAP_POSITIVE_X+e,n+1,v,g,_,r.image[e])}}}T(n)&&n.mipmapsAutoUpdate===!0&&E(t.TEXTURE_CUBE_MAP),u.__version=l.version,n.onUpdate&&n.onUpdate(n)}e.__version=n.version}function _e(e,n,r,i,s,l){let d=c.convert(r.format,r.colorSpace),f=c.convert(r.type),p=O(r.internalFormat,d,f,r.normalized,r.colorSpace),m=o.get(n),h=o.get(r);if(h.__renderTarget=n,!m.__hasExternalTextures){let e=Math.max(1,n.width>>l),r=Math.max(1,n.height>>l);s===t.TEXTURE_3D||s===t.TEXTURE_2D_ARRAY?a.texImage3D(s,l,p,e,r,n.depth,0,d,f,null):a.texImage2D(s,l,p,e,r,0,d,f,null)}a.bindFramebuffer(t.FRAMEBUFFER,e),st(n)?u.framebufferTexture2DMultisampleEXT(t.FRAMEBUFFER,i,s,h.__webglTexture,0,at(n)):(s===t.TEXTURE_2D||s>=t.TEXTURE_CUBE_MAP_POSITIVE_X&&s<=t.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&t.framebufferTexture2D(t.FRAMEBUFFER,i,s,h.__webglTexture,l),a.bindFramebuffer(t.FRAMEBUFFER,null)}function et(e,n,r){if(t.bindRenderbuffer(t.RENDERBUFFER,e),n.depthBuffer){let i=n.depthTexture,a=i&&i.isDepthTexture?i.type:null,o=k(n.stencilBuffer,a),s=n.stencilBuffer?t.DEPTH_STENCIL_ATTACHMENT:t.DEPTH_ATTACHMENT;st(n)?u.renderbufferStorageMultisampleEXT(t.RENDERBUFFER,at(n),o,n.width,n.height):r?t.renderbufferStorageMultisample(t.RENDERBUFFER,at(n),o,n.width,n.height):t.renderbufferStorage(t.RENDERBUFFER,o,n.width,n.height),t.framebufferRenderbuffer(t.FRAMEBUFFER,s,t.RENDERBUFFER,e)}else{let e=n.textures;for(let i=0;i<e.length;i++){let a=e[i],o=c.convert(a.format,a.colorSpace),s=c.convert(a.type),l=O(a.internalFormat,o,s,a.normalized,a.colorSpace);st(n)?u.renderbufferStorageMultisampleEXT(t.RENDERBUFFER,at(n),l,n.width,n.height):r?t.renderbufferStorageMultisample(t.RENDERBUFFER,at(n),l,n.width,n.height):t.renderbufferStorage(t.RENDERBUFFER,l,n.width,n.height)}}t.bindRenderbuffer(t.RENDERBUFFER,null)}function tt(e,n,r){let i=n.isWebGLCubeRenderTarget===!0;if(a.bindFramebuffer(t.FRAMEBUFFER,e),!(n.depthTexture&&n.depthTexture.isDepthTexture))throw Error(`THREE.WebGLTextures: renderTarget.depthTexture must be an instance of THREE.DepthTexture.`);let s=o.get(n.depthTexture);s.__renderTarget=n;let c=i?n.depthTexture.image[0]:n.depthTexture.image;s.__webglTexture&&c.width===n.width&&c.height===n.height||(c.width=n.width,c.height=n.height,n.depthTexture.needsUpdate=!0),i?ce(n.depthTexture,0):se(n.depthTexture,0);let l=s.__webglTexture,d=at(n),f=i?t.TEXTURE_CUBE_MAP_POSITIVE_X+r:t.TEXTURE_2D,p=n.depthTexture.format===1027?t.DEPTH_STENCIL_ATTACHMENT:t.DEPTH_ATTACHMENT;if(n.depthTexture.format===1026)st(n)?u.framebufferTexture2DMultisampleEXT(t.FRAMEBUFFER,p,f,l,0,d):t.framebufferTexture2D(t.FRAMEBUFFER,p,f,l,0);else if(n.depthTexture.format===1027)st(n)?u.framebufferTexture2DMultisampleEXT(t.FRAMEBUFFER,p,f,l,0,d):t.framebufferTexture2D(t.FRAMEBUFFER,p,f,l,0);else throw Error(`THREE.WebGLTextures: Unknown depthTexture format.`)}function nt(e){let n=o.get(e),r=e.isWebGLCubeRenderTarget===!0;if(n.__boundDepthTexture!==e.depthTexture){let t=e.depthTexture;if(n.__depthDisposeCallback&&n.__depthDisposeCallback(),t){let e=()=>{delete n.__boundDepthTexture,delete n.__depthDisposeCallback,t.removeEventListener(`dispose`,e)};t.addEventListener(`dispose`,e),n.__depthDisposeCallback=e}n.__boundDepthTexture=t}if(e.depthTexture&&!n.__autoAllocateDepthBuffer){if(r)for(let t=0;t<6;t++)tt(n.__webglFramebuffer[t],e,t);else e.texture.mipmaps.length>0?tt(n.__webglFramebuffer[0],e,0):tt(n.__webglFramebuffer,e,0)}else if(r){n.__webglDepthbuffer=[];for(let r=0;r<6;r++)if(a.bindFramebuffer(t.FRAMEBUFFER,n.__webglFramebuffer[r]),n.__webglDepthbuffer[r]===void 0)n.__webglDepthbuffer[r]=t.createRenderbuffer(),et(n.__webglDepthbuffer[r],e,!1);else{let i=e.stencilBuffer?t.DEPTH_STENCIL_ATTACHMENT:t.DEPTH_ATTACHMENT,a=n.__webglDepthbuffer[r];t.bindRenderbuffer(t.RENDERBUFFER,a),t.framebufferRenderbuffer(t.FRAMEBUFFER,i,t.RENDERBUFFER,a)}}else if(e.texture.mipmaps.length>0?a.bindFramebuffer(t.FRAMEBUFFER,n.__webglFramebuffer[0]):a.bindFramebuffer(t.FRAMEBUFFER,n.__webglFramebuffer),n.__webglDepthbuffer===void 0)n.__webglDepthbuffer=t.createRenderbuffer(),et(n.__webglDepthbuffer,e,!1);else{let r=e.stencilBuffer?t.DEPTH_STENCIL_ATTACHMENT:t.DEPTH_ATTACHMENT,i=n.__webglDepthbuffer;t.bindRenderbuffer(t.RENDERBUFFER,i),t.framebufferRenderbuffer(t.FRAMEBUFFER,r,t.RENDERBUFFER,i)}a.bindFramebuffer(t.FRAMEBUFFER,null)}let rt=[];function at(e){return Math.min(s.maxSamples,e.samples)}function st(e){let t=o.get(e);return e.samples>0&&n.has(`WEBGL_multisampled_render_to_texture`)===!0&&t.__useRenderToTexture!==!1}function ct(e,t){let n=e.colorSpace,r=e.format,i=e.type;return e.isCompressedTexture===!0||e.isVideoTexture===!0||n!==`srgb-linear`&&n!==``&&(B.getTransfer(n)===`srgb`?(r!==1023||i!==1009)&&y(`WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType.`):N(`WebGLTextures: Unsupported texture color space:`,n)),t}function ut(e){return typeof HTMLImageElement<`u`&&e instanceof HTMLImageElement?(f.width=e.naturalWidth||e.width,f.height=e.naturalHeight||e.height):typeof VideoFrame<`u`&&e instanceof VideoFrame?(f.width=e.displayWidth,f.height=e.displayHeight):(f.width=e.width,f.height=e.height),f}this.allocateTextureUnit=function(){let e=L;return e>=s.maxTextures&&y(`WebGLTextures: Trying to use `+(e+1)+` texture units while this GPU supports only `+s.maxTextures),L+=1,e},this.resetTextureUnits=function(){L=0},this.getTextureUnits=function(){return L},this.setTextureUnits=function(e){L=e},this.setTexture2D=se,this.setTexture2DArray=function(e,n){let r=o.get(e);e.isRenderTargetTexture===!1&&e.version>0&&r.__version!==e.version?he(r,e,n):(e.isExternalTexture&&(r.__webglTexture=e.sourceTexture?e.sourceTexture:null),a.bindTexture(t.TEXTURE_2D_ARRAY,r.__webglTexture,t.TEXTURE0+n))},this.setTexture3D=function(e,n){let r=o.get(e);e.isRenderTargetTexture===!1&&e.version>0&&r.__version!==e.version?he(r,e,n):a.bindTexture(t.TEXTURE_3D,r.__webglTexture,t.TEXTURE0+n)},this.setTextureCube=ce,this.rebindTextures=function(e,n,r){let i=o.get(e);n!==void 0&&_e(i.__webglFramebuffer,e,e.texture,t.COLOR_ATTACHMENT0,t.TEXTURE_2D,0),r!==void 0&&nt(e)},this.setupRenderTarget=function(e){let n=e.texture,r=o.get(e),i=o.get(n);e.addEventListener(`dispose`,ne),A(e);let s=e.textures,u=e.isWebGLCubeRenderTarget===!0,d=s.length>1;if(d||(i.__webglTexture===void 0&&(i.__webglTexture=t.createTexture()),i.__version=n.version,l.memory.textures++),u){r.__webglFramebuffer=[];for(let e=0;e<6;e++)if(n.mipmaps.length>0){r.__webglFramebuffer[e]=[];for(let i=0;i<n.mipmaps.length;i++)r.__webglFramebuffer[e][i]=t.createFramebuffer()}else r.__webglFramebuffer[e]=t.createFramebuffer()}else{if(n.mipmaps.length>0){r.__webglFramebuffer=[];for(let e=0;e<n.mipmaps.length;e++)r.__webglFramebuffer[e]=t.createFramebuffer()}else r.__webglFramebuffer=t.createFramebuffer();if(d)for(let e=0,n=s.length;e<n;e++){let n=o.get(s[e]);n.__webglTexture===void 0&&(n.__webglTexture=t.createTexture(),l.memory.textures++)}if(e.samples>0&&st(e)===!1){r.__webglMultisampledFramebuffer=t.createFramebuffer(),r.__webglColorRenderbuffer=[],a.bindFramebuffer(t.FRAMEBUFFER,r.__webglMultisampledFramebuffer);for(let n=0;n<s.length;n++){let i=s[n];r.__webglColorRenderbuffer[n]=t.createRenderbuffer(),t.bindRenderbuffer(t.RENDERBUFFER,r.__webglColorRenderbuffer[n]);let a=c.convert(i.format,i.colorSpace),o=c.convert(i.type),l=O(i.internalFormat,a,o,i.normalized,i.colorSpace,e.isXRRenderTarget===!0),u=at(e);t.renderbufferStorageMultisample(t.RENDERBUFFER,u,l,e.width,e.height),t.framebufferRenderbuffer(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0+n,t.RENDERBUFFER,r.__webglColorRenderbuffer[n])}t.bindRenderbuffer(t.RENDERBUFFER,null),e.depthBuffer&&(r.__webglDepthRenderbuffer=t.createRenderbuffer(),et(r.__webglDepthRenderbuffer,e,!0)),a.bindFramebuffer(t.FRAMEBUFFER,null)}}if(u){a.bindTexture(t.TEXTURE_CUBE_MAP,i.__webglTexture),R(t.TEXTURE_CUBE_MAP,n);for(let i=0;i<6;i++)if(n.mipmaps.length>0)for(let a=0;a<n.mipmaps.length;a++)_e(r.__webglFramebuffer[i][a],e,n,t.COLOR_ATTACHMENT0,t.TEXTURE_CUBE_MAP_POSITIVE_X+i,a);else _e(r.__webglFramebuffer[i],e,n,t.COLOR_ATTACHMENT0,t.TEXTURE_CUBE_MAP_POSITIVE_X+i,0);T(n)?E(t.TEXTURE_CUBE_MAP):n.mipmaps.length>0&&t.texParameteri(t.TEXTURE_CUBE_MAP,t.TEXTURE_MAX_LEVEL,n.mipmaps.length-1),a.unbindTexture()}else if(d){for(let n=0,i=s.length;n<i;n++){let i=s[n],c=o.get(i),l=t.TEXTURE_2D;(e.isWebGL3DRenderTarget||e.isWebGLArrayRenderTarget)&&(l=e.isWebGL3DRenderTarget?t.TEXTURE_3D:t.TEXTURE_2D_ARRAY),a.bindTexture(l,c.__webglTexture),R(l,i),_e(r.__webglFramebuffer,e,i,t.COLOR_ATTACHMENT0+n,l,0),T(i)&&E(l)}a.unbindTexture()}else{let o=t.TEXTURE_2D;if((e.isWebGL3DRenderTarget||e.isWebGLArrayRenderTarget)&&(o=e.isWebGL3DRenderTarget?t.TEXTURE_3D:t.TEXTURE_2D_ARRAY),a.bindTexture(o,i.__webglTexture),R(o,n),n.mipmaps.length>0)for(let i=0;i<n.mipmaps.length;i++)_e(r.__webglFramebuffer[i],e,n,t.COLOR_ATTACHMENT0,o,i);else _e(r.__webglFramebuffer,e,n,t.COLOR_ATTACHMENT0,o,0);T(n)?E(o):n.mipmaps.length>0&&t.texParameteri(o,t.TEXTURE_MAX_LEVEL,n.mipmaps.length-1),a.unbindTexture()}e.depthBuffer&&nt(e)},this.updateRenderTargetMipmap=function(e){let t=e.textures;for(let n=0,r=t.length;n<r;n++){let r=t[n];if(T(r)&&r.mipmapsAutoUpdate===!0){let t=D(e),n=o.get(r).__webglTexture;a.bindTexture(t,n),E(t),a.unbindTexture()}}},this.updateMultisampleRenderTarget=function(e){if(e.samples>0){if(st(e)===!1){let n=e.textures,r=e.width,i=e.height,s=t.COLOR_BUFFER_BIT,c=e.stencilBuffer?t.DEPTH_STENCIL_ATTACHMENT:t.DEPTH_ATTACHMENT,l=o.get(e),u=n.length>1;if(u)for(let e=0;e<n.length;e++)a.bindFramebuffer(t.FRAMEBUFFER,l.__webglMultisampledFramebuffer),t.framebufferRenderbuffer(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0+e,t.RENDERBUFFER,null),a.bindFramebuffer(t.FRAMEBUFFER,l.__webglFramebuffer),t.framebufferTexture2D(t.DRAW_FRAMEBUFFER,t.COLOR_ATTACHMENT0+e,t.TEXTURE_2D,null,0);a.bindFramebuffer(t.READ_FRAMEBUFFER,l.__webglMultisampledFramebuffer),e.texture.mipmaps.length>0?a.bindFramebuffer(t.DRAW_FRAMEBUFFER,l.__webglFramebuffer[0]):a.bindFramebuffer(t.DRAW_FRAMEBUFFER,l.__webglFramebuffer);for(let a=0;a<n.length;a++){if(e.resolveDepthBuffer&&(e.depthBuffer&&(s|=t.DEPTH_BUFFER_BIT),e.stencilBuffer&&e.resolveStencilBuffer&&(s|=t.STENCIL_BUFFER_BIT)),u){t.framebufferRenderbuffer(t.READ_FRAMEBUFFER,t.COLOR_ATTACHMENT0,t.RENDERBUFFER,l.__webglColorRenderbuffer[a]);let e=o.get(n[a]).__webglTexture;t.framebufferTexture2D(t.DRAW_FRAMEBUFFER,t.COLOR_ATTACHMENT0,t.TEXTURE_2D,e,0)}t.blitFramebuffer(0,0,r,i,0,0,r,i,s,t.NEAREST),d===!0&&(rt.length=0,rt.push(t.COLOR_ATTACHMENT0+a),e.depthBuffer&&e.storeMultisampledDepthBuffer===!1&&rt.push(c),t.invalidateFramebuffer(t.READ_FRAMEBUFFER,rt))}if(a.bindFramebuffer(t.READ_FRAMEBUFFER,null),a.bindFramebuffer(t.DRAW_FRAMEBUFFER,null),u)for(let e=0;e<n.length;e++){a.bindFramebuffer(t.FRAMEBUFFER,l.__webglMultisampledFramebuffer),t.framebufferRenderbuffer(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0+e,t.RENDERBUFFER,l.__webglColorRenderbuffer[e]);let r=o.get(n[e]).__webglTexture;a.bindFramebuffer(t.FRAMEBUFFER,l.__webglFramebuffer),t.framebufferTexture2D(t.DRAW_FRAMEBUFFER,t.COLOR_ATTACHMENT0+e,t.TEXTURE_2D,r,0)}a.bindFramebuffer(t.DRAW_FRAMEBUFFER,l.__webglMultisampledFramebuffer)}else if(e.depthBuffer&&e.storeMultisampledDepthBuffer===!1&&d){let n=e.stencilBuffer?t.DEPTH_STENCIL_ATTACHMENT:t.DEPTH_ATTACHMENT;t.invalidateFramebuffer(t.DRAW_FRAMEBUFFER,[n])}}},this.setupDepthRenderbuffer=nt,this.setupFrameBufferTexture=_e,this.useMultisampledRTT=st,this.dispose=function(){for(let e of v){let t=e.deref();t!==void 0&&(t.isRenderTarget===!0?F(t):re(t))}v.clear(),h.clear()}}function gd(e,t){return{convert:function(n,r=``){let i,a=B.getTransfer(r);if(n===1009)return e.UNSIGNED_BYTE;if(n===1017)return e.UNSIGNED_SHORT_4_4_4_4;if(n===1018)return e.UNSIGNED_SHORT_5_5_5_1;if(n===35902)return e.UNSIGNED_INT_5_9_9_9_REV;if(n===35899)return e.UNSIGNED_INT_10F_11F_11F_REV;if(n===1010)return e.BYTE;if(n===1011)return e.SHORT;if(n===1012)return e.UNSIGNED_SHORT;if(n===1013)return e.INT;if(n===1014)return e.UNSIGNED_INT;if(n===1015)return e.FLOAT;if(n===1016)return e.HALF_FLOAT;if(n===1021)return e.ALPHA;if(n===1022)return e.RGB;if(n===1023)return e.RGBA;if(n===1026)return e.DEPTH_COMPONENT;if(n===1027)return e.DEPTH_STENCIL;if(n===1028)return e.RED;if(n===1029)return e.RED_INTEGER;if(n===1030)return e.RG;if(n===1031)return e.RG_INTEGER;if(n===1033)return e.RGBA_INTEGER;if(n===33776||n===33777||n===33778||n===33779){if(a===`srgb`){if((i=t.get(`WEBGL_compressed_texture_s3tc_srgb`))!==null){if(n===33776)return i.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(n===33777)return i.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(n===33778)return i.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(n===33779)return i.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null}else if((i=t.get(`WEBGL_compressed_texture_s3tc`))!==null){if(n===33776)return i.COMPRESSED_RGB_S3TC_DXT1_EXT;if(n===33777)return i.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(n===33778)return i.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(n===33779)return i.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null}if(n===35840||n===35841||n===35842||n===35843){if((i=t.get(`WEBGL_compressed_texture_pvrtc`))!==null){if(n===35840)return i.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(n===35841)return i.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(n===35842)return i.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(n===35843)return i.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null}if(n===36196||n===37492||n===37496||n===37488||n===37489||n===37490||n===37491){if((i=t.get(`WEBGL_compressed_texture_etc`))!==null){if(n===36196||n===37492)return a===`srgb`?i.COMPRESSED_SRGB8_ETC2:i.COMPRESSED_RGB8_ETC2;if(n===37496)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:i.COMPRESSED_RGBA8_ETC2_EAC;if(n===37488)return i.COMPRESSED_R11_EAC;if(n===37489)return i.COMPRESSED_SIGNED_R11_EAC;if(n===37490)return i.COMPRESSED_RG11_EAC;if(n===37491)return i.COMPRESSED_SIGNED_RG11_EAC}else return null}if(n===37808||n===37809||n===37810||n===37811||n===37812||n===37813||n===37814||n===37815||n===37816||n===37817||n===37818||n===37819||n===37820||n===37821){if((i=t.get(`WEBGL_compressed_texture_astc`))!==null){if(n===37808)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:i.COMPRESSED_RGBA_ASTC_4x4_KHR;if(n===37809)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:i.COMPRESSED_RGBA_ASTC_5x4_KHR;if(n===37810)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:i.COMPRESSED_RGBA_ASTC_5x5_KHR;if(n===37811)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:i.COMPRESSED_RGBA_ASTC_6x5_KHR;if(n===37812)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:i.COMPRESSED_RGBA_ASTC_6x6_KHR;if(n===37813)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:i.COMPRESSED_RGBA_ASTC_8x5_KHR;if(n===37814)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:i.COMPRESSED_RGBA_ASTC_8x6_KHR;if(n===37815)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:i.COMPRESSED_RGBA_ASTC_8x8_KHR;if(n===37816)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:i.COMPRESSED_RGBA_ASTC_10x5_KHR;if(n===37817)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:i.COMPRESSED_RGBA_ASTC_10x6_KHR;if(n===37818)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:i.COMPRESSED_RGBA_ASTC_10x8_KHR;if(n===37819)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:i.COMPRESSED_RGBA_ASTC_10x10_KHR;if(n===37820)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:i.COMPRESSED_RGBA_ASTC_12x10_KHR;if(n===37821)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:i.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null}if(n===36492||n===36494||n===36495){if((i=t.get(`EXT_texture_compression_bptc`))!==null){if(n===36492)return a===`srgb`?i.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:i.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(n===36494)return i.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(n===36495)return i.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null}if(n===36283||n===36284||n===36285||n===36286){if((i=t.get(`EXT_texture_compression_rgtc`))!==null){if(n===36283)return i.COMPRESSED_RED_RGTC1_EXT;if(n===36284)return i.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(n===36285)return i.COMPRESSED_RED_GREEN_RGTC2_EXT;if(n===36286)return i.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null}return n===1020?e.UNSIGNED_INT_24_8:e[n]===void 0?null:e[n]}}}var _d=`
void main() {

	gl_Position = vec4( position, 1.0 );

}`,ef=`
uniform sampler2DArray depthColor;
uniform float depthWidth;
uniform float depthHeight;

void main() {

	vec2 coord = vec2( gl_FragCoord.x / depthWidth, gl_FragCoord.y / depthHeight );

	if ( coord.x >= 1.0 ) {

		gl_FragDepth = texture( depthColor, vec3( coord.x - 1.0, coord.y, 1 ) ).r;

	} else {

		gl_FragDepth = texture( depthColor, vec3( coord.x, coord.y, 0 ) ).r;

	}

}`,tf=class{constructor(){this.texture=null,this.mesh=null,this.depthNear=0,this.depthFar=0}init(e,t){if(this.texture===null){let n=new tr(e.texture);(e.depthNear!==t.depthNear||e.depthFar!==t.depthFar)&&(this.depthNear=e.depthNear,this.depthFar=e.depthFar),this.texture=n}}getMesh(e){if(this.texture!==null&&this.mesh===null){let t=e.cameras[0].viewport,n=new ge({vertexShader:_d,fragmentShader:ef,uniforms:{depthColor:{value:this.texture},depthWidth:{value:t.z},depthHeight:{value:t.w}}});this.mesh=new ln(new he(20,20),n)}return this.mesh}reset(){this.texture=null,this.mesh=null}getDepthTexture(){return this.texture}},nf=class extends ce{constructor(e,t){super();let n=this,r=null,i=1,a=null,o=`local-floor`,s=1,l=null,u=null,d=null,f=null,p=null,m=null,g=typeof XRWebGLBinding<`u`,_=new tf,v={},b=t.getContextAttributes(),x=null,S=null,T=[],D=[],k=new w,ee=null,A=null,j=new V;j.viewport=new O;let te=new V;te.viewport=new O;let M=[j,te],N=new ne,P=null,re=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(e){let t=T[e];return t===void 0&&(t=new C,T[e]=t),t.getTargetRaySpace()},this.getControllerGrip=function(e){let t=T[e];return t===void 0&&(t=new C,T[e]=t),t.getGripSpace()},this.getHand=function(e){let t=T[e];return t===void 0&&(t=new C,T[e]=t),t.getHandSpace()};function F(e){let t=D.indexOf(e.inputSource);if(t===-1)return;let n=T[t];n!==void 0&&(n.update(e.inputSource,e.frame,l||a),n.dispatchEvent({type:e.type,data:e.inputSource}))}function I(){r.removeEventListener(`select`,F),r.removeEventListener(`selectstart`,F),r.removeEventListener(`selectend`,F),r.removeEventListener(`squeeze`,F),r.removeEventListener(`squeezestart`,F),r.removeEventListener(`squeezeend`,F),r.removeEventListener(`end`,I),r.removeEventListener(`inputsourceschange`,ie);for(let e=0;e<T.length;e++){let t=D[e];t!==null&&(D[e]=null,T[e].disconnect(t))}P=null,re=null,_.reset();for(let e in v)delete v[e];if(e.setRenderTarget(x),p=null,f=null,d=null,r=null,S=null,ce.stop(),n.isPresenting=!1,e.setPixelRatio(ee),e.setSize(k.width,k.height,!1),A!==null){let e=A.camera;e.fov=A.fov,e.zoom=A.zoom,e.updateProjectionMatrix(),A=null}n.dispatchEvent({type:`sessionend`})}this.setFramebufferScaleFactor=function(e){i=e,n.isPresenting===!0&&y(`WebXRManager: Cannot change framebuffer scale while presenting.`)},this.setReferenceSpaceType=function(e){o=e,n.isPresenting===!0&&y(`WebXRManager: Cannot change reference space type while presenting.`)},this.getReferenceSpace=function(){return l||a},this.setReferenceSpace=function(e){l=e},this.getBaseLayer=function(){return f===null?p:f},this.getBinding=function(){return d===null&&g&&(d=new XRWebGLBinding(r,t)),d},this.getFrame=function(){return m},this.getSession=function(){return r},this.setSession=async function(u){if((r=u)!==null){if(x=e.getRenderTarget(),r.addEventListener(`select`,F),r.addEventListener(`selectstart`,F),r.addEventListener(`selectend`,F),r.addEventListener(`squeeze`,F),r.addEventListener(`squeezestart`,F),r.addEventListener(`squeezeend`,F),r.addEventListener(`end`,I),r.addEventListener(`inputsourceschange`,ie),b.xrCompatible!==!0&&await t.makeXRCompatible(),ee=e.getPixelRatio(),e.getSize(k),g&&`createProjectionLayer`in XRWebGLBinding.prototype){let n=null,a=null,o=null;b.depth&&(o=b.stencil?t.DEPTH24_STENCIL8:t.DEPTH_COMPONENT24,n=b.stencil?lt:rt,a=b.stencil?c:E);let s={colorFormat:t.RGBA8,depthFormat:o,scaleFactor:i};d=this.getBinding(),f=d.createProjectionLayer(s),r.updateRenderState({layers:[f]}),e.setPixelRatio(1),e.setSize(f.textureWidth,f.textureHeight,!1),S=new h(f.textureWidth,f.textureHeight,{format:se,type:nr,depthTexture:new W(f.textureWidth,f.textureHeight,a,void 0,void 0,void 0,void 0,void 0,void 0,n),stencilBuffer:b.stencil,colorSpace:e.outputColorSpace,samples:b.antialias?4:0,resolveDepthBuffer:f.ignoreDepthValues===!1,resolveStencilBuffer:f.ignoreDepthValues===!1,storeMultisampledDepthBuffer:f.ignoreDepthValues===!1,storeMultisampledStencilBuffer:f.ignoreDepthValues===!1})}else{let n={antialias:b.antialias,alpha:!0,depth:b.depth,stencil:b.stencil,framebufferScaleFactor:i};p=new XRWebGLLayer(r,t,n),r.updateRenderState({baseLayer:p}),e.setPixelRatio(1),e.setSize(p.framebufferWidth,p.framebufferHeight,!1),S=new h(p.framebufferWidth,p.framebufferHeight,{format:se,type:nr,colorSpace:e.outputColorSpace,stencilBuffer:b.stencil,resolveDepthBuffer:p.ignoreDepthValues===!1,resolveStencilBuffer:p.ignoreDepthValues===!1,storeMultisampledDepthBuffer:p.ignoreDepthValues===!1,storeMultisampledStencilBuffer:p.ignoreDepthValues===!1})}S.isXRRenderTarget=!0,this.setFoveation(s),l=null,a=await r.requestReferenceSpace(o),ce.setContext(r),ce.start(),n.isPresenting=!0,n.dispatchEvent({type:`sessionstart`})}},this.getEnvironmentBlendMode=function(){if(r!==null)return r.environmentBlendMode},this.getDepthTexture=function(){return _.getDepthTexture()};function ie(e){for(let t=0;t<e.removed.length;t++){let n=e.removed[t],r=D.indexOf(n);r>=0&&(D[r]=null,T[r].disconnect(n))}for(let t=0;t<e.added.length;t++){let n=e.added[t],r=D.indexOf(n);if(r===-1){for(let e=0;e<T.length;e++)if(e>=D.length){D.push(n),r=e;break}else if(D[e]===null){D[e]=n,r=e;break}if(r===-1)break}let i=T[r];i&&i.connect(n)}}function ae(e,t){t===null?e.matrixWorld.copy(e.matrix):e.matrixWorld.multiplyMatrices(t.matrixWorld,e.matrix),e.matrixWorldInverse.copy(e.matrixWorld).invert()}this.updateCamera=function(e){if(r===null)return;let t=e.near,n=e.far;_.texture!==null&&(_.depthNear>0&&(t=_.depthNear),_.depthFar>0&&(n=_.depthFar)),N.near=te.near=j.near=t,N.far=te.far=j.far=n,(P!==N.near||re!==N.far)&&(r.updateRenderState({depthNear:N.near,depthFar:N.far}),P=N.near,re=N.far),N.layers.mask=e.layers.mask|6,j.layers.mask=N.layers.mask&-5,te.layers.mask=N.layers.mask&-3;let i=e.parent,a=N.cameras;ae(N,i);for(let e=0;e<a.length;e++)ae(a[e],i);N.projectionMatrix.copy(j.projectionMatrix),N.projectionMatrixInverse.copy(j.projectionMatrixInverse),A===null&&e.isPerspectiveCamera&&(A={camera:e,fov:e.fov,zoom:e.zoom}),L(e,N,i)};function L(e,t,n){n===null?e.matrix.copy(t.matrixWorld):(e.matrix.copy(n.matrixWorld),e.matrix.invert(),e.matrix.multiply(t.matrixWorld)),e.matrix.decompose(e.position,e.quaternion,e.scale),e.updateMatrixWorld(!0),e.projectionMatrix.copy(t.projectionMatrix),e.projectionMatrixInverse.copy(t.projectionMatrixInverse),e.isPerspectiveCamera&&(e.fov=on*2*Math.atan(1/e.projectionMatrix.elements[5]),e.zoom=1)}this.getCamera=function(){return N},this.getFoveation=function(){if(f!==null||p!==null)return s},this.setFoveation=function(e){s=e,f!==null&&(f.fixedFoveation=e),p!==null&&p.fixedFoveation!==void 0&&(p.fixedFoveation=e)},this.hasDepthSensing=function(){return _.texture!==null},this.getDepthSensingMesh=function(){return _.getMesh(N)},this.getCameraTexture=function(e){return v[e]};let oe=null,ce=new cr;ce.setAnimationLoop(function(t,i){if(u=i.getViewerPose(l||a),m=i,u!==null){let t=u.views;p!==null&&(e.setRenderTargetFramebuffer(S,p.framebuffer),e.setRenderTarget(S));let i=!1;t.length!==N.cameras.length&&(N.cameras.length=0,i=!0);for(let n=0;n<t.length;n++){let r=t[n],a=null;if(p!==null)a=p.getViewport(r);else{let t=d.getViewSubImage(f,r);a=t.viewport,n===0&&(e.setRenderTargetTextures(S,t.colorTexture,t.depthStencilTexture),e.setRenderTarget(S))}let o=M[n];o===void 0&&(o=new V,o.layers.enable(n),o.viewport=new O,M[n]=o),o.matrix.fromArray(r.transform.matrix),o.matrix.decompose(o.position,o.quaternion,o.scale),o.projectionMatrix.fromArray(r.projectionMatrix),o.projectionMatrixInverse.copy(o.projectionMatrix).invert(),o.viewport.set(a.x,a.y,a.width,a.height),n===0&&(N.matrix.copy(o.matrix),N.matrix.decompose(N.position,N.quaternion,N.scale)),i===!0&&N.cameras.push(o)}let a=r.enabledFeatures;if(a&&a.includes(`depth-sensing`)&&r.depthUsage==`gpu-optimized`&&g){d=n.getBinding();let e=d.getDepthInformation(t[0]);e&&e.isValid&&e.texture&&_.init(e,r.renderState)}if(a&&a.includes(`camera-access`)&&g){e.state.unbindTexture(),d=n.getBinding();for(let e=0;e<t.length;e++){let n=t[e].camera;if(n){let e=v[n];e||(e=new tr,v[n]=e);let t=d.getCameraImage(n);e.sourceTexture=t}}}}for(let e=0;e<T.length;e++){let t=D[e],n=T[e];t!==null&&n!==void 0&&n.update(t,i,l||a)}oe&&oe(t,i),i.detectedPlanes&&n.dispatchEvent({type:`planesdetected`,data:i}),m=null}),this.setAnimationLoop=function(e){oe=e},this.dispose=function(){}}},rf=new S,af=new f;af.set(-1,0,0,0,1,0,0,0,1);function of(e,t){function n(e,t){e.matrixAutoUpdate===!0&&e.updateMatrix(),t.value.copy(e.matrix)}function r(e,r){e.opacity.value=r.opacity,r.color&&e.diffuse.value.copy(r.color),r.emissive&&e.emissive.value.copy(r.emissive).multiplyScalar(r.emissiveIntensity),r.map&&(e.map.value=r.map,n(r.map,e.mapTransform)),r.alphaMap&&(e.alphaMap.value=r.alphaMap,n(r.alphaMap,e.alphaMapTransform)),r.bumpMap&&(e.bumpMap.value=r.bumpMap,n(r.bumpMap,e.bumpMapTransform),e.bumpScale.value=r.bumpScale,r.side===1&&(e.bumpScale.value*=-1)),r.normalMap&&(e.normalMap.value=r.normalMap,n(r.normalMap,e.normalMapTransform),e.normalScale.value.copy(r.normalScale),r.side===1&&e.normalScale.value.negate()),r.displacementMap&&(e.displacementMap.value=r.displacementMap,n(r.displacementMap,e.displacementMapTransform),e.displacementScale.value=r.displacementScale,e.displacementBias.value=r.displacementBias),r.emissiveMap&&(e.emissiveMap.value=r.emissiveMap,n(r.emissiveMap,e.emissiveMapTransform)),r.specularMap&&(e.specularMap.value=r.specularMap,n(r.specularMap,e.specularMapTransform)),r.alphaTest>0&&(e.alphaTest.value=r.alphaTest);let i=t.get(r),a=i.envMap,o=i.envMapRotation;a&&(e.envMap.value=a,e.envMapRotation.value.setFromMatrix4(rf.makeRotationFromEuler(o)).transpose(),a.isCubeTexture&&a.isRenderTargetTexture===!1&&e.envMapRotation.value.premultiply(af),e.reflectivity.value=r.reflectivity,e.ior.value=r.ior,e.refractionRatio.value=r.refractionRatio),r.lightMap&&(e.lightMap.value=r.lightMap,e.lightMapIntensity.value=r.lightMapIntensity,n(r.lightMap,e.lightMapTransform)),r.aoMap&&(e.aoMap.value=r.aoMap,e.aoMapIntensity.value=r.aoMapIntensity,n(r.aoMap,e.aoMapTransform))}function i(e,t,r,i){e.diffuse.value.copy(t.color),e.opacity.value=t.opacity,e.size.value=t.size*r,e.scale.value=i*.5,t.map&&(e.map.value=t.map,n(t.map,e.uvTransform)),t.alphaMap&&(e.alphaMap.value=t.alphaMap,n(t.alphaMap,e.alphaMapTransform)),t.alphaTest>0&&(e.alphaTest.value=t.alphaTest)}function a(e,t){e.diffuse.value.copy(t.color),e.opacity.value=t.opacity,e.rotation.value=t.rotation,t.map&&(e.map.value=t.map,n(t.map,e.mapTransform)),t.alphaMap&&(e.alphaMap.value=t.alphaMap,n(t.alphaMap,e.alphaMapTransform)),t.alphaTest>0&&(e.alphaTest.value=t.alphaTest)}function o(e,t){e.metalness.value=t.metalness,t.metalnessMap&&(e.metalnessMap.value=t.metalnessMap,n(t.metalnessMap,e.metalnessMapTransform)),e.roughness.value=t.roughness,t.roughnessMap&&(e.roughnessMap.value=t.roughnessMap,n(t.roughnessMap,e.roughnessMapTransform)),t.envMap&&(e.envMapIntensity.value=t.envMapIntensity)}function s(e,t,r){e.ior.value=t.ior,t.diffuseRoughness>0&&(e.diffuseRoughness.value=t.diffuseRoughness,t.diffuseRoughnessMap&&(e.diffuseRoughnessMap.value=t.diffuseRoughnessMap,n(t.diffuseRoughnessMap,e.diffuseRoughnessMapTransform))),t.sheen>0&&(e.sheenColor.value.copy(t.sheenColor).multiplyScalar(t.sheen),e.sheenRoughness.value=t.sheenRoughness,t.sheenColorMap&&(e.sheenColorMap.value=t.sheenColorMap,n(t.sheenColorMap,e.sheenColorMapTransform)),t.sheenRoughnessMap&&(e.sheenRoughnessMap.value=t.sheenRoughnessMap,n(t.sheenRoughnessMap,e.sheenRoughnessMapTransform))),t.clearcoat>0&&(e.clearcoat.value=t.clearcoat,e.clearcoatRoughness.value=t.clearcoatRoughness,t.clearcoatMap&&(e.clearcoatMap.value=t.clearcoatMap,n(t.clearcoatMap,e.clearcoatMapTransform)),t.clearcoatRoughnessMap&&(e.clearcoatRoughnessMap.value=t.clearcoatRoughnessMap,n(t.clearcoatRoughnessMap,e.clearcoatRoughnessMapTransform)),t.clearcoatNormalMap&&(e.clearcoatNormalMap.value=t.clearcoatNormalMap,n(t.clearcoatNormalMap,e.clearcoatNormalMapTransform),e.clearcoatNormalScale.value.copy(t.clearcoatNormalScale),t.side===1&&e.clearcoatNormalScale.value.negate())),t.dispersion>0&&(e.dispersion.value=t.dispersion),t.retroreflectivity>0&&(e.retroreflectivity.value=t.retroreflectivity),t.iridescence>0&&(e.iridescence.value=t.iridescence,e.iridescenceIOR.value=t.iridescenceIOR,e.iridescenceThicknessMinimum.value=t.iridescenceThicknessMinimum,e.iridescenceThicknessMaximum.value=t.iridescenceThicknessMaximum,t.iridescenceMap&&(e.iridescenceMap.value=t.iridescenceMap,n(t.iridescenceMap,e.iridescenceMapTransform)),t.iridescenceThicknessMap&&(e.iridescenceThicknessMap.value=t.iridescenceThicknessMap,n(t.iridescenceThicknessMap,e.iridescenceThicknessMapTransform))),t.transmission>0&&(e.transmission.value=t.transmission,e.transmissionSamplerMap.value=r.texture,e.transmissionSamplerSize.value.set(r.width,r.height),t.transmissionMap&&(e.transmissionMap.value=t.transmissionMap,n(t.transmissionMap,e.transmissionMapTransform)),e.thickness.value=t.thickness,t.thicknessMap&&(e.thicknessMap.value=t.thicknessMap,n(t.thicknessMap,e.thicknessMapTransform)),e.attenuationDistance.value=t.attenuationDistance,e.attenuationColor.value.copy(t.attenuationColor)),t.anisotropy>0&&(e.anisotropyVector.value.set(t.anisotropy*Math.cos(t.anisotropyRotation),t.anisotropy*Math.sin(t.anisotropyRotation)),t.anisotropyMap&&(e.anisotropyMap.value=t.anisotropyMap,n(t.anisotropyMap,e.anisotropyMapTransform))),e.specularIntensity.value=t.specularIntensity,e.specularColor.value.copy(t.specularColor),t.specularColorMap&&(e.specularColorMap.value=t.specularColorMap,n(t.specularColorMap,e.specularColorMapTransform)),t.specularIntensityMap&&(e.specularIntensityMap.value=t.specularIntensityMap,n(t.specularIntensityMap,e.specularIntensityMapTransform))}return{refreshFogUniforms:function(t,n){n.color.getRGB(t.fogColor.value,re(e)),n.isFog?(t.fogNear.value=n.near,t.fogFar.value=n.far):n.isFogExp2&&(t.fogDensity.value=n.density)},refreshMaterialUniforms:function(e,c,l,u,d){c.isNodeMaterial?c.uniformsNeedUpdate=!1:c.isMeshBasicMaterial?r(e,c):c.isMeshLambertMaterial?(r(e,c),c.envMap&&(e.envMapIntensity.value=c.envMapIntensity)):c.isMeshToonMaterial?(r(e,c),function(e,t){t.gradientMap&&(e.gradientMap.value=t.gradientMap)}(e,c)):c.isMeshPhongMaterial?(r(e,c),function(e,t){e.specular.value.copy(t.specular),e.shininess.value=Math.max(t.shininess,1e-4)}(e,c),c.envMap&&(e.envMapIntensity.value=c.envMapIntensity)):c.isMeshStandardMaterial?(r(e,c),o(e,c),c.isMeshPhysicalMaterial&&s(e,c,d)):c.isMeshMatcapMaterial?(r(e,c),function(e,t){t.matcap&&(e.matcap.value=t.matcap)}(e,c)):c.isMeshDepthMaterial?r(e,c):c.isMeshDistanceMaterial?(r(e,c),function(e,n){let r=t.get(n).light;e.referencePosition.value.setFromMatrixPosition(r.matrixWorld),e.nearDistance.value=r.shadow.camera.near,e.farDistance.value=r.shadow.camera.far}(e,c)):c.isMeshNormalMaterial?r(e,c):c.isLineBasicMaterial?(function(e,t){e.diffuse.value.copy(t.color),e.opacity.value=t.opacity,t.map&&(e.map.value=t.map,n(t.map,e.mapTransform))}(e,c),c.isLineDashedMaterial&&function(e,t){e.dashSize.value=t.dashSize,e.totalSize.value=t.dashSize+t.gapSize,e.scale.value=t.scale}(e,c)):c.isPointsMaterial?i(e,c,l,u):c.isSpriteMaterial?a(e,c):c.isShadowMaterial?(e.color.value.copy(c.color),e.opacity.value=c.opacity):c.isShaderMaterial&&(c.uniformsNeedUpdate=!1)}}}function sf(e,t,n,r){let i={},a={};function o(t){let n=i[t.id],r=t.uniforms,a=t.__cache;e.bindBuffer(e.UNIFORM_BUFFER,n);for(let e=0,t=r.length;e<t;e++){let t=r[e];if(Array.isArray(t))for(let n=0,r=t.length;n<r;n++)s(t[n],e,n,a);else s(t,e,0,a)}e.bindBuffer(e.UNIFORM_BUFFER,null)}function s(t,n,r,i){if(l(t,n,r,i)===!0){let n=t.__offset,r=t.value;if(Array.isArray(r)){let e=0;for(let n=0;n<r.length;n++){let i=r[n],a=f(i,!0);c(i,t.__data,e),e+=a.storage/Float32Array.BYTES_PER_ELEMENT}}else c(r,t.__data,0);e.bufferSubData(e.UNIFORM_BUFFER,n,t.__data)}}function c(e,t,n){typeof e==`number`||typeof e==`boolean`?t[n]=e:e.isMatrix3?(t[n]=e.elements[0],t[n+1]=e.elements[1],t[n+2]=e.elements[2],t[n+3]=0,t[n+4]=e.elements[3],t[n+5]=e.elements[4],t[n+6]=e.elements[5],t[n+7]=0,t[n+8]=e.elements[6],t[n+9]=e.elements[7],t[n+10]=e.elements[8],t[n+11]=0):ArrayBuffer.isView(e)?t.set(e.subarray(0,t.length-n),n):e.toArray(t,n)}function l(e,t,n,r){let i=e.value,a=t+`_`+n;if(Array.isArray(i)){r[a]===void 0&&(r[a]=[]);let e=r[a],t=!1;for(let n=0;n<i.length;n++)u(i[n],e,n)===!0&&(t=!0);return t}return u(i,r,a)}function u(e,t,n){if(t[n]===void 0)return t[n]=typeof e==`number`||typeof e==`boolean`?e:ArrayBuffer.isView(e)?e.slice():e.clone(),!0;{let r=t[n];if(typeof e==`number`||typeof e==`boolean`){if(r!==e)return t[n]=e,!0}else if(ArrayBuffer.isView(e))return!0;else if(r.equals(e)===!1)return r.copy(e),!0}return!1}function d(e){let t=e.uniforms,n=0;for(let e=0,r=t.length;e<r;e++){let r=Array.isArray(t[e])?t[e]:[t[e]];for(let i=0,a=r.length;i<a;i++){let a=r[i],o=Array.isArray(a.value)?a.value:[a.value],s=Array.isArray(t[e])||Array.isArray(a.value),c=n;for(let e=0,t=o.length;e<t;e++){let t=f(o[e],s),r=n%16,i=r%t.boundary,a=r+i;n+=i,a!==0&&16-a<t.storage&&(n+=16-a),e===0&&(c=n),n+=t.storage}a.__data=new(a.type===`int`?Int32Array:a.type===`uint`?Uint32Array:Float32Array)((n-c)/Float32Array.BYTES_PER_ELEMENT),a.__offset=c}}let r=n%16;return r>0&&(n+=16-r),e.__size=n,e.__cache={},this}function f(e,t){let n={boundary:0,storage:0};return typeof e==`number`||typeof e==`boolean`?(n.boundary=4,n.storage=4):e.isVector2?(n.boundary=8,n.storage=8):e.isVector3||e.isColor?(n.boundary=16,n.storage=12):e.isVector4?(n.boundary=16,n.storage=16):e.isMatrix3?(n.boundary=16,n.storage=48):e.isMatrix4?(n.boundary=16,n.storage=64):e.isTexture?y(`WebGLRenderer: Texture samplers can not be part of an uniforms group.`):ArrayBuffer.isView(e)?(n.boundary=16,n.storage=e.byteLength):y(`WebGLRenderer: Unsupported uniform value type.`,e),t===!0&&(n.boundary=16,n.storage=Math.ceil(n.storage/16)*16),n}function p(t){let n=t.target;n.removeEventListener(`dispose`,p),e.deleteBuffer(i[n.id]),delete i[n.id],delete a[n.id]}return{bind:function(e,t){let n=t.program;r.uniformBlockBinding(e,n,i[e.id])},update:function(n,s){let c=i[n.id];c===void 0&&(d(n),c=function(t){let n=e.createBuffer(),r=t.__size,i=t.usage;return e.bindBuffer(e.UNIFORM_BUFFER,n),e.bufferData(e.UNIFORM_BUFFER,r,i),e.bindBuffer(e.UNIFORM_BUFFER,null),n}(n),i[n.id]=c,n.addEventListener(`dispose`,p));let l=s.program;r.updateUBOMapping(n,l);let u=t.render.frame;a[n.id]!==u&&(o(n),a[n.id]=u)},dispose:function(){for(let t in i)e.deleteBuffer(i[t]);i={},a={}}}}var cf=new Uint16Array([12469,15057,12620,14925,13266,14620,13807,14376,14323,13990,14545,13625,14713,13328,14840,12882,14931,12528,14996,12233,15039,11829,15066,11525,15080,11295,15085,10976,15082,10705,15073,10495,13880,14564,13898,14542,13977,14430,14158,14124,14393,13732,14556,13410,14702,12996,14814,12596,14891,12291,14937,11834,14957,11489,14958,11194,14943,10803,14921,10506,14893,10278,14858,9960,14484,14039,14487,14025,14499,13941,14524,13740,14574,13468,14654,13106,14743,12678,14818,12344,14867,11893,14889,11509,14893,11180,14881,10751,14852,10428,14812,10128,14765,9754,14712,9466,14764,13480,14764,13475,14766,13440,14766,13347,14769,13070,14786,12713,14816,12387,14844,11957,14860,11549,14868,11215,14855,10751,14825,10403,14782,10044,14729,9651,14666,9352,14599,9029,14967,12835,14966,12831,14963,12804,14954,12723,14936,12564,14917,12347,14900,11958,14886,11569,14878,11247,14859,10765,14828,10401,14784,10011,14727,9600,14660,9289,14586,8893,14508,8533,15111,12234,15110,12234,15104,12216,15092,12156,15067,12010,15028,11776,14981,11500,14942,11205,14902,10752,14861,10393,14812,9991,14752,9570,14682,9252,14603,8808,14519,8445,14431,8145,15209,11449,15208,11451,15202,11451,15190,11438,15163,11384,15117,11274,15055,10979,14994,10648,14932,10343,14871,9936,14803,9532,14729,9218,14645,8742,14556,8381,14461,8020,14365,7603,15273,10603,15272,10607,15267,10619,15256,10631,15231,10614,15182,10535,15118,10389,15042,10167,14963,9787,14883,9447,14800,9115,14710,8665,14615,8318,14514,7911,14411,7507,14279,7198,15314,9675,15313,9683,15309,9712,15298,9759,15277,9797,15229,9773,15166,9668,15084,9487,14995,9274,14898,8910,14800,8539,14697,8234,14590,7790,14479,7409,14367,7067,14178,6621,15337,8619,15337,8631,15333,8677,15325,8769,15305,8871,15264,8940,15202,8909,15119,8775,15022,8565,14916,8328,14804,8009,14688,7614,14569,7287,14448,6888,14321,6483,14088,6171,15350,7402,15350,7419,15347,7480,15340,7613,15322,7804,15287,7973,15229,8057,15148,8012,15046,7846,14933,7611,14810,7357,14682,7069,14552,6656,14421,6316,14251,5948,14007,5528,15356,5942,15356,5977,15353,6119,15348,6294,15332,6551,15302,6824,15249,7044,15171,7122,15070,7050,14949,6861,14818,6611,14679,6349,14538,6067,14398,5651,14189,5311,13935,4958,15359,4123,15359,4153,15356,4296,15353,4646,15338,5160,15311,5508,15263,5829,15188,6042,15088,6094,14966,6001,14826,5796,14678,5543,14527,5287,14377,4985,14133,4586,13869,4257,15360,1563,15360,1642,15358,2076,15354,2636,15341,3350,15317,4019,15273,4429,15203,4732,15105,4911,14981,4932,14836,4818,14679,4621,14517,4386,14359,4156,14083,3795,13808,3437,15360,122,15360,137,15358,285,15355,636,15344,1274,15322,2177,15281,2765,15215,3223,15120,3451,14995,3569,14846,3567,14681,3466,14511,3305,14344,3121,14037,2800,13753,2467,15360,0,15360,1,15359,21,15355,89,15346,253,15325,479,15287,796,15225,1148,15133,1492,15008,1749,14856,1882,14685,1886,14506,1783,14324,1608,13996,1398,13702,1183]),lf=null;function uf(){return lf===null&&(lf=new gn(cf,16,16,v,s),lf.name=`DFG_LUT`,lf.minFilter=j,lf.magFilter=j,lf.wrapS=ot,lf.wrapT=ot,lf.generateMipmaps=!1,lf.needsUpdate=!0),lf}var df=class{constructor(e={}){let{canvas:t=or(),context:r=null,depth:i=!0,stencil:a=!1,alpha:l=!1,antialias:f=!1,premultipliedAlpha:p=!0,preserveDrawingBuffer:m=!1,powerPreference:g=`default`,failIfMajorPerformanceCaveat:_=!1,reversedDepthBuffer:v=!1,outputBufferType:b=nr}=e;this.isWebGLRenderer=!0;let x;if(r!==null){if(typeof WebGLRenderingContext<`u`&&r instanceof WebGLRenderingContext)throw Error(`THREE.WebGLRenderer: WebGL 1 is not supported since r163.`);x=r.getContextAttributes().alpha}else x=l;let C=b,w=new Set([er,ae,ee]),D=new Set([nr,E,ht,c,gt,n]),k=new Uint32Array(4),A=new Int32Array(4),j={textures:[],min:[],max:[],resolution:[]},M=null,P=null,ne=[],re=[],F=null;this.domElement=t,this.debug={checkShaderErrors:!0,diagnostics:{keywords:!1},onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this.toneMapping=0,this.toneMappingExposure=1,this.transmissionResolutionScale=1;let I=this,ie=!1,L=null,oe=null,se=null,ce=null;this._outputColorSpace=ue;let le=0,de=0,R=null,fe=-1,pe=null,me=new O,he=new O,ge=null,_e=new G(0),et=0,tt=t.width,nt=t.height,rt=1,it=null,at=null,ot=new O(0,0,tt,nt),st=new O(0,0,tt,nt),ct=!1,lt=new te,ut=new o,dt=!1,ft=!1,pt=new S,mt=new T,_t=new O,en={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0},tn=!1;function nn(){return R===null?rt:1}let z=r;function rn(e,n){return t.getContext(e,n)}let V,an,H,on,U,W,sn,ln,un,dn,fn,pn,mn,hn,gn,_n,tr,rr,ir,ar,K,q,ur;try{let e={alpha:!0,depth:i,stencil:a,antialias:f,premultipliedAlpha:p,preserveDrawingBuffer:m,powerPreference:g,failIfMajorPerformanceCaveat:_};if(`setAttribute`in t&&t.setAttribute(`data-engine`,`three.js r187`),t.addEventListener(`webglcontextlost`,pr,!1),t.addEventListener(`webglcontextrestored`,ti,!1),t.addEventListener(`webglcontextcreationerror`,ni,!1),z===null){let t=`webgl2`;if((z=rn(t,e))===null)throw rn(t)?Error(`THREE.WebGLRenderer: Error creating WebGL context with your selected attributes.`):Error(`THREE.WebGLRenderer: Error creating WebGL context.`)}dr()}catch(e){throw t.removeEventListener(`webglcontextlost`,pr,!1),t.removeEventListener(`webglcontextrestored`,ti,!1),t.removeEventListener(`webglcontextcreationerror`,ni,!1),N(`WebGLRenderer: `+e.message),e}function dr(){V=new ta(z),V.init(),K=new gd(z,V),an=new _r(z,V,e,K),H=new md(z,V),an.reversedDepthBuffer&&v&&H.buffers.depth.setReversed(!0),oe=z.createFramebuffer(),se=z.createFramebuffer(),ce=z.createFramebuffer(),on=new ia(z),U=new fu,W=new hd(z,V,H,U,an,K,on),sn=new ea(I),ln=new lr(z),q=new hr(z,ln),un=new na(z,ln,on,q),dn=new oa(z,un,ln,q,on),rr=new aa(z,an,W),gn=new ei(U),fn=new du(I,sn,V,an,q,gn),pn=new of(I,U),mn=new gu,hn=new ad(V),tr=new mr(I,sn,H,dn,x,p),_n=new pd(I,dn,an),ur=new sf(z,on,an,H),ir=new gr(z,V,on),ar=new ra(z,V,on),on.programs=fn.programs,I.capabilities=an,I.extensions=V,I.properties=U,I.renderLists=mn,I.shadowMap=_n,I.state=H,I.info=on}C!==1009&&(F=new ca(C,t.width,t.height,f,i,a));let fr=new nf(I,z);this.xr=fr,this.getContext=function(){return z},this.getContextAttributes=function(){return z.getContextAttributes()},this.forceContextLoss=function(){let e=V.get(`WEBGL_lose_context`);e&&e.loseContext()},this.forceContextRestore=function(){let e=V.get(`WEBGL_lose_context`);e&&e.restoreContext()},this.getPixelRatio=function(){return rt},this.setPixelRatio=function(e){e!==void 0&&(rt=e,this.setSize(tt,nt,!1))},this.getSize=function(e){return e.set(tt,nt)},this.setSize=function(e,n,r=!0){fr.isPresenting?y(`WebGLRenderer: Can't change size while VR device is presenting.`):(tt=e,nt=n,t.width=Math.floor(e*rt),t.height=Math.floor(n*rt),r===!0&&(t.style.width=e+`px`,t.style.height=n+`px`),F!==null&&F.setSize(t.width,t.height),this.setViewport(0,0,e,n))},this.getDrawingBufferSize=function(e){return e.set(tt*rt,nt*rt).floor()},this.setDrawingBufferSize=function(e,n,r){tt=e,nt=n,rt=r,t.width=Math.floor(e*r),t.height=Math.floor(n*r),this.setViewport(0,0,e,n)},this.setEffects=function(e){if(C===1009)N(`WebGLRenderer: setEffects() requires outputBufferType set to HalfFloatType or FloatType.`);else{if(e){for(let t=0;t<e.length;t++)if(e[t].isOutputPass===!0){y(`WebGLRenderer: OutputPass is not needed in setEffects(). Tone mapping and color space conversion are applied automatically.`);break}}F.setEffects(e||[])}},this.getCurrentViewport=function(e){return e.copy(me)},this.getViewport=function(e){return e.copy(ot)},this.setViewport=function(e,t,n,r){e.isVector4?ot.set(e.x,e.y,e.z,e.w):ot.set(e,t,n,r),H.viewport(me.copy(ot).multiplyScalar(nn()).round())},this.getScissor=function(e){return e.copy(st)},this.setScissor=function(e,t,n,r){e.isVector4?st.set(e.x,e.y,e.z,e.w):st.set(e,t,n,r),H.scissor(he.copy(st).multiplyScalar(nn()).round())},this.getScissorTest=function(){return ct},this.setScissorTest=function(e){H.setScissorTest(ct=e)},this.setOpaqueSort=function(e){it=e},this.setTransparentSort=function(e){at=e},this.getClearColor=function(e){return e.copy(tr.getClearColor())},this.setClearColor=function(){tr.setClearColor(...arguments)},this.getClearAlpha=function(){return tr.getClearAlpha()},this.setClearAlpha=function(){tr.setClearAlpha(...arguments)},this.clear=function(e=!0,t=!0,n=!0){let r=0;if(e){let e=!1;if(R!==null){let t=R.texture.format;e=w.has(t)}if(e){let e=R.texture.type,t=D.has(e),n=tr.getClearColor(),r=tr.getClearAlpha(),i=n.r,a=n.g,o=n.b;t?(k[0]=i,k[1]=a,k[2]=o,k[3]=r,z.clearBufferuiv(z.COLOR,0,k)):(A[0]=i,A[1]=a,A[2]=o,A[3]=r,z.clearBufferiv(z.COLOR,0,A))}else r|=z.COLOR_BUFFER_BIT}t&&(r|=z.DEPTH_BUFFER_BIT,this.state.buffers.depth.setMask(!0)),n&&(r|=z.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(0xffffffff)),r!==0&&z.clear(r)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.setNodesHandler=function(e){e.setRenderer(this),L=e},this.dispose=function(){t.removeEventListener(`webglcontextlost`,pr,!1),t.removeEventListener(`webglcontextrestored`,ti,!1),t.removeEventListener(`webglcontextcreationerror`,ni,!1),tr.dispose(),mn.dispose(),hn.dispose(),W.dispose(),U.dispose(),sn.dispose(),dn.dispose(),un.dispose(),q.dispose(),ur.dispose(),fn.dispose(),fr.dispose(),fr.removeEventListener(`sessionstart`,oi),fr.removeEventListener(`sessionend`,si),ci.stop()};function pr(e){e.preventDefault(),d(`WebGLRenderer: Context Lost.`),ie=!0}function ti(){d(`WebGLRenderer: Context Restored.`),ie=!1;let e=on.autoReset,t=_n.enabled,n=_n.autoUpdate,r=_n.needsUpdate,i=_n.type;dr(),on.autoReset=e,_n.enabled=t,_n.autoUpdate=n,_n.needsUpdate=r,_n.type=i}function ni(e){N(`WebGLRenderer: A WebGL context could not be created. Reason: `,e.statusMessage)}function ri(e){let t=e.target;t.removeEventListener(`dispose`,ri),function(e){(function(e){let t=U.get(e).programs;t!==void 0&&(t.forEach(function(e){fn.releaseProgram(e)}),e.isShaderMaterial&&fn.releaseShaderCache(e))})(e),U.remove(e)}(t)}this.renderBufferDirect=function(e,t,n,r,i,a){t===null&&(t=en);let o=i.isMesh&&i.matrixWorld.determinantAffine()<0,s=la(e,t,n,r,i);H.setMaterial(r,o);let c=n.index,l=1;if(r.wireframe===!0){if((c=un.getWireframeAttribute(n))===void 0)return;l=2}let u=n.drawRange,d=n.attributes.position,f=u.start*l,p=(u.start+u.count)*l;a!==null&&(f=Math.max(f,a.start*l),p=Math.min(p,(a.start+a.count)*l)),c===null?d!=null&&(f=Math.max(f,0),p=Math.min(p,d.count)):(f=Math.max(f,0),p=Math.min(p,c.count));let m=p-f;if(m<0||m===1/0)return;q.setup(i,r,s,n,c);let h,g=ir;if(c!==null&&(h=ln.get(c),(g=ar).setIndex(h)),i.isMesh)r.wireframe===!0?(H.setLineWidth(r.wireframeLinewidth*nn()),g.setMode(z.LINES)):g.setMode(z.TRIANGLES);else if(i.isLine){let e=r.linewidth;e===void 0&&(e=1),H.setLineWidth(e*nn()),i.isLineSegments?g.setMode(z.LINES):i.isLineLoop?g.setMode(z.LINE_LOOP):g.setMode(z.LINE_STRIP)}else i.isPoints?g.setMode(z.POINTS):i.isSprite&&g.setMode(z.TRIANGLES);if(i.isBatchedMesh){if(V.get(`WEBGL_multi_draw`))g.renderMultiDraw(i._multiDrawStarts,i._multiDrawCounts,i._multiDrawCount);else{let e=i._multiDrawStarts,t=i._multiDrawCounts,n=i._multiDrawCount,a=c?ln.get(c).bytesPerElement:1,o=U.get(r).currentProgram.getUniforms();for(let r=0;r<n;r++)o.setValue(z,`_gl_DrawID`,r),g.render(e[r]/a,t[r])}}else if(i.isInstancedMesh)g.renderInstances(f,m,i.count);else if(n.isInstancedBufferGeometry){let e=n._maxInstanceCount===void 0?1/0:n._maxInstanceCount,t=Math.min(n.instanceCount,e);g.renderInstances(f,m,t)}else g.render(f,m)};function ii(e,t,n,r){L!==null&&e.isNodeMaterial&&L.setObject(r,e),dt===!0&&gn.setState(e,n,!1),e.transparent===!0&&e.side===2&&e.forceSinglePass===!1?(e.side=1,e.needsUpdate=!0,hi(e,t,r),e.side=0,e.needsUpdate=!0,hi(e,t,r),e.side=2):hi(e,t,r)}this.compile=function(e,t,n=null){n===null&&(n=e),L!==null&&L.renderStart(e,t,n),P=hn.get(n),P.init(t),re.push(P),n.traverseVisible(function(e){e.isLight&&e.layers.test(t.layers)&&(P.pushLight(e),e.castShadow&&P.pushShadow(e))}),e!==n&&e.traverseVisible(function(e){e.isLight&&e.layers.test(t.layers)&&(P.pushLight(e),e.castShadow&&P.pushShadow(e))}),P.setupLights(),L!==null&&L.updateLights(P.state.lightsArray),ft=this.localClippingEnabled,(dt=gn.init(this.clippingPlanes,ft))===!0&&gn.setGlobalState(this.clippingPlanes,t),L!==null&&_n.render(P.state.shadowsArray,n,t);let r=new Set;return e.traverse(function(e){if(!(e.isMesh||e.isPoints||e.isLine||e.isSprite))return;let i=e.material;if(i){if(Array.isArray(i))for(let a=0;a<i.length;a++){let o=i[a];ii(o,n,t,e),r.add(o)}else ii(i,n,t,e),r.add(i)}}),P=re.pop(),L!==null&&L.renderEnd(),r},this.compileAsync=function(e,t,n=null){let r=this.compile(e,t,n);return new Promise(t=>{function n(){r.forEach(function(e){let t=U.get(e).currentProgram;(t===void 0||t.isReady())&&r.delete(e)}),r.size===0?t(e):setTimeout(n,10)}V.get(`KHR_parallel_shader_compile`)===null?setTimeout(n,10):n()})};let ai=null;function oi(){ci.stop()}function si(){ci.start()}let ci=new cr;ci.setAnimationLoop(function(e){ai&&ai(e)}),typeof self<`u`&&ci.setContext(self),this.setAnimationLoop=function(e){ai=e,fr.setAnimationLoop(e),e===null?ci.stop():ci.start()},fr.addEventListener(`sessionstart`,oi),fr.addEventListener(`sessionend`,si),this.render=function(e,t){if(t!==void 0&&t.isCamera!==!0){N(`WebGLRenderer.render: camera is not an instance of THREE.Camera.`);return}if(ie===!0)return;L!==null&&L.renderStart(e,t);let n=fr.enabled===!0&&fr.isPresenting===!0,r=F!==null&&(R===null||n)&&F.begin(I,R);if(e.matrixWorldAutoUpdate===!0&&e.updateMatrixWorld(),t.parent===null&&t.matrixWorldAutoUpdate===!0&&t.updateMatrixWorld(),fr.enabled===!0&&fr.isPresenting===!0&&(F===null||F.isCompositing()===!1)&&(fr.cameraAutoUpdate===!0&&fr.updateCamera(t),t=fr.getCamera()),e.isScene===!0&&e.onBeforeRender(I,e,t,R),P=hn.get(e,re.length),P.init(t),P.state.textureUnits=W.getTextureUnits(),re.push(P),pt.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),t.isArrayCamera?ut.setFromArrayCamera(t):lt.setFromProjectionMatrix(pt,u,t.reversedDepth),ft=this.localClippingEnabled,dt=gn.init(this.clippingPlanes,ft),M=mn.get(e,ne.length),M.init(),ne.push(M),this.info.render.frame++,fr.enabled===!0&&fr.isPresenting===!0){let e=I.xr.getDepthSensingMesh();e!==null&&li(e,t,-1/0,I.sortObjects)}li(e,t,0,I.sortObjects),M.finish(),L!==null&&L.updateLights(P.state.lightsArray),I.sortObjects===!0&&M.sort(it,at),(tn=fr.enabled===!1||fr.isPresenting===!1||fr.hasDepthSensing()===!1)&&tr.addToRenderList(M,e),this.info.autoReset===!0&&this.info.reset(),dt===!0&&gn.beginShadows();let i=P.state.shadowsArray;if(_n.render(i,e,t),dt===!0&&gn.endShadows(),(r&&F.hasRenderPass())===!1){let n=M.opaque,r=M.transmissive;if(P.setupLights(),t.isArrayCamera){let i=t.cameras;if(r.length>0)for(let t=0,a=i.length;t<a;t++)di(n,r,e,i[t]);tn&&tr.render(e);for(let t=0,n=i.length;t<n;t++){let n=i[t];ui(M,e,n,n.viewport)}}else r.length>0&&di(n,r,e,t),tn&&tr.render(e),ui(M,e,t)}R!==null&&de===0&&(W.updateMultisampleRenderTarget(R),W.updateRenderTargetMipmap(R)),r&&F.end(I),e.isScene===!0&&e.onAfterRender(I,e,t),q.resetDefaultState(),fe=-1,pe=null,re.pop(),re.length>0?(P=re[re.length-1],W.setTextureUnits(P.state.textureUnits),dt===!0&&gn.setGlobalState(I.clippingPlanes,P.state.camera)):P=null,ne.pop(),M=ne.length>0?ne[ne.length-1]:null,L!==null&&L.renderEnd()};function li(e,t,n,r){if(e.visible===!1)return;if(e.layers.test(t.layers)){if(e.isGroup)n=e.renderOrder;else if(e.isLOD)e.autoUpdate===!0&&e.update(t);else if(e.isLight)P.pushLight(e),e.castShadow&&P.pushShadow(e);else if(e.isSprite){let i=t.isArrayCamera?ut:lt;if(!e.frustumCulled||e.intersectsFrustum(i)){r&&_t.setFromMatrixPosition(e.matrixWorld).applyMatrix4(pt);let i=dn.update(e),a=e.material;a.visible&&M.push(e,i,a,n,_t.z,null,t)}}else if(e.isMesh||e.isLine||e.isPoints){let i=t.isArrayCamera?ut:lt;if(!e.frustumCulled||e.intersectsFrustum(i)){let i=dn.update(e),a=e.material;if(r&&(e.boundingSphere===void 0?(i.boundingSphere===null&&i.computeBoundingSphere(),_t.copy(i.boundingSphere.center)):(e.boundingSphere===null&&e.computeBoundingSphere(),_t.copy(e.boundingSphere.center)),_t.applyMatrix4(e.matrixWorld).applyMatrix4(pt)),Array.isArray(a)){let r=i.groups;for(let o=0,s=r.length;o<s;o++){let s=r[o],c=a[s.materialIndex];c&&c.visible&&M.push(e,i,c,n,_t.z,s,t)}}else a.visible&&M.push(e,i,a,n,_t.z,null,t)}}}let i=e.children;for(let e=0,a=i.length;e<a;e++)li(i[e],t,n,r)}function ui(e,t,n,r){let{opaque:i,transmissive:a,transparent:o}=e;P.setupLightsView(n),dt===!0&&gn.setGlobalState(I.clippingPlanes,n),r&&H.viewport(me.copy(r)),i.length>0&&fi(i,t,n),a.length>0&&fi(a,t,n),o.length>0&&fi(o,t,n),H.buffers.depth.setTest(!0),H.buffers.depth.setMask(!0),H.buffers.color.setMask(!0),H.setPolygonOffset(!1)}function di(e,t,n,r){if((n.isScene===!0?n.overrideMaterial:null)!==null)return;if(P.state.transmissionRenderTarget[r.id]===void 0){let e=V.has(`EXT_color_buffer_half_float`)||V.has(`EXT_color_buffer_float`);P.state.transmissionRenderTarget[r.id]=new h(1,1,{generateMipmaps:!0,type:e?s:nr,minFilter:sr,samples:Math.max(4,an.samples),stencilBuffer:a,resolveDepthBuffer:!1,resolveStencilBuffer:!1,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,colorSpace:B.workingColorSpace})}let i=P.state.transmissionRenderTarget[r.id],o=r.viewport||me;i.setSize(o.z*I.transmissionResolutionScale,o.w*I.transmissionResolutionScale);let c=I.getRenderTarget(),l=I.getActiveCubeFace(),u=I.getActiveMipmapLevel();I.setRenderTarget(i),I.getClearColor(_e),(et=I.getClearAlpha())<1&&I.setClearColor(0xffffff,.5),I.clear(),tn&&tr.render(n);let d=I.toneMapping;I.toneMapping=0;let f=r.viewport;if(r.viewport!==void 0&&(r.viewport=void 0),P.setupLightsView(r),dt===!0&&gn.setGlobalState(I.clippingPlanes,r),fi(e,n,r),W.updateMultisampleRenderTarget(i),W.updateRenderTargetMipmap(i),V.has(`WEBGL_multisampled_render_to_texture`)===!1){let e=!1;for(let i=0,a=t.length;i<a;i++){let{object:a,geometry:o,material:s,group:c}=t[i];if(s.side===2&&a.layers.test(r.layers)){let t=s.side;s.side=1,s.needsUpdate=!0,pi(a,n,r,o,s,c),s.side=t,s.needsUpdate=!0,e=!0}}e===!0&&(W.updateMultisampleRenderTarget(i),W.updateRenderTargetMipmap(i))}I.setRenderTarget(c,l,u),I.setClearColor(_e,et),f!==void 0&&(r.viewport=f),I.toneMapping=d}function fi(e,t,n){let r=t.isScene===!0?t.overrideMaterial:null;for(let i=0,a=e.length;i<a;i++){let a=e[i],{object:o,geometry:s,group:c}=a,l=a.material;l.allowOverride===!0&&r!==null&&(l=r),o.layers.test(n.layers)&&pi(o,t,n,s,l,c)}}function pi(e,t,n,r,i,a){L!==null&&i.isNodeMaterial&&L.setObject(e,i),e.onBeforeRender(I,t,n,r,i,a),e.modelViewMatrix.multiplyMatrices(n.matrixWorldInverse,e.matrixWorld),e.normalMatrix.getNormalMatrix(e.modelViewMatrix),i.onBeforeRender(I,t,n,r,e,a),i.transparent===!0&&i.side===2&&i.forceSinglePass===!1?(i.side=1,i.needsUpdate=!0,I.renderBufferDirect(n,t,r,i,e,a),i.side=0,i.needsUpdate=!0,I.renderBufferDirect(n,t,r,i,e,a),i.side=2):I.renderBufferDirect(n,t,r,i,e,a),e.onAfterRender(I,t,n,r,i,a)}function mi(e){let t=0;for(let n of e)n.texture!==null&&t++;return t}function hi(e,t,n){t.isScene!==!0&&(t=en);let r=U.get(e),i=P.state.lights,a=P.state.shadowsArray,o=i.state.version,s=fn.getParameters(e,i.state,a,t,n,P.state.lightProbeGridArray),c=fn.getProgramCacheKey(s),l=r.programs;r.environment=e.isMeshStandardMaterial||e.isMeshLambertMaterial||e.isMeshPhongMaterial?t.environment:null,r.fog=t.fog;let u=e.isMeshStandardMaterial||e.isMeshLambertMaterial&&!e.envMap||e.isMeshPhongMaterial&&!e.envMap;r.envMap=sn.get(e.envMap||r.environment,u),r.envMapRotation=r.environment!==null&&e.envMap===null?t.environmentRotation:e.envMapRotation,l===void 0&&(e.addEventListener(`dispose`,ri),l=new Map,r.programs=l,r.programVariants=new Map);let d=l.get(c);if(d!==void 0){if(r.currentProgram===d&&r.lightsStateVersion===o)return sa(e,s),d}else s.uniforms=fn.getUniforms(e),L!==null&&e.isNodeMaterial&&L.build(e,n,s),e.onBeforeCompile(s,I),d=fn.acquireProgram(s,c),l.set(c,d),r.uniforms=s.uniforms;let f=r.uniforms;return(!e.isShaderMaterial&&!e.isRawShaderMaterial||e.clipping===!0)&&(f.clippingPlanes=gn.uniform),sa(e,s),r.needsLights=e.isMeshLambertMaterial||e.isMeshToonMaterial||e.isMeshPhongMaterial||e.isMeshStandardMaterial||e.isShadowMaterial||e.isShaderMaterial&&e.lights===!0,r.lightsStateVersion=o,r.needsLights&&(f.ambientLightColor.value=i.state.ambient,f.lightProbe.value=i.state.probe,f.sunLights.value=i.state.sun,f.sunLightShadows.value=i.state.sunShadow,f.directionalLights.value=i.state.directional,f.directionalLightShadows.value=i.state.directionalShadow,f.spotLights.value=i.state.spot,f.spotLightShadows.value=i.state.spotShadow,f.rectAreaLights.value=i.state.rectArea,f.ltc_1.value=i.state.rectAreaLTC1,f.ltc_2.value=i.state.rectAreaLTC2,f.pointLights.value=i.state.point,f.pointLightShadows.value=i.state.pointShadow,f.hemisphereLights.value=i.state.hemi,f.sunShadowMatrix.value=i.state.sunShadowMatrix,f.sunShadowCascade.value=i.state.sunShadowCascade,f.directionalShadowMatrix.value=i.state.directionalShadowMatrix,f.spotLightMatrix.value=i.state.spotLightMatrix,f.spotLightMap.value=i.state.spotLightMap,f.pointShadowMatrix.value=i.state.pointShadowMatrix),r.numLightProbeGrids=mi(P.state.lightProbeGridArray),r.currentProgram=d,r.uniformsList=null,d}function gi(e,t,n,r,i){let a=U.get(e),o=a.currentProgram.id+`,`+r+`,`+i,s=a.programVariants.get(o);return s===void 0?(s=hi(e,t,n),a.programVariants.set(o,s)):(a.currentProgram=s,a.uniformsList=null,a.outputColorSpace=r,a.toneMapping=i),s}function _i(e){if(e.uniformsList===null){let t=e.currentProgram.getUniforms();e.uniformsList=el.seqWithValue(t.seq,e.uniforms)}return e.uniformsList}function sa(e,t){let n=U.get(e);n.outputColorSpace=t.outputColorSpace,n.batching=t.batching,n.batchingColor=t.batchingColor,n.instancing=t.instancing,n.instancingColor=t.instancingColor,n.instancingMorph=t.instancingMorph,n.skinning=t.skinning,n.morphTargets=t.morphTargets,n.morphNormals=t.morphNormals,n.morphColors=t.morphColors,n.morphTargetsCount=t.morphTargetsCount,n.numClippingPlanes=t.numClippingPlanes,n.numIntersection=t.numClipIntersection,n.vertexAlphas=t.vertexAlphas,n.vertexTangents=t.vertexTangents,n.toneMapping=t.toneMapping}function la(e,t,n,r,i){t.isScene!==!0&&(t=en),W.resetTextureUnits();let a=t.fog,o=r.isMeshStandardMaterial||r.isMeshLambertMaterial||r.isMeshPhongMaterial?t.environment:null,s=R===null?I.outputColorSpace:R.isXRRenderTarget===!0?R.texture.colorSpace:B.workingColorSpace,c=r.isMeshStandardMaterial||r.isMeshLambertMaterial&&!r.envMap||r.isMeshPhongMaterial&&!r.envMap,l=sn.get(r.envMap||o,c),u=r.vertexColors===!0&&!!n.attributes.color&&n.attributes.color.itemSize===4,d=!!n.attributes.tangent&&(!!r.normalMap||r.anisotropy>0),f=!!n.morphAttributes.position,p=!!n.morphAttributes.normal,m=!!n.morphAttributes.color,h=0;r.toneMapped&&(R===null||R.isXRRenderTarget===!0)&&(h=I.toneMapping);let g=n.morphAttributes.position||n.morphAttributes.normal||n.morphAttributes.color,_=g===void 0?0:g.length,v=U.get(r),y=P.state.lights;if(dt===!0&&(ft===!0||e!==pe)){let t=e===pe&&r.id===fe;gn.setState(r,e,t)}let b=!1,x=!1;r.version===v.__version?v.needsLights&&v.lightsStateVersion!==y.state.version||i.isBatchedMesh&&v.batching===!1||!i.isBatchedMesh&&v.batching===!0||i.isBatchedMesh&&v.batchingColor===!0&&i._colorsTexture===null||i.isBatchedMesh&&v.batchingColor===!1&&i._colorsTexture!==null||i.isInstancedMesh&&v.instancing===!1||!i.isInstancedMesh&&v.instancing===!0||i.isSkinnedMesh&&v.skinning===!1||!i.isSkinnedMesh&&v.skinning===!0||i.isInstancedMesh&&v.instancingColor===!0&&i.instanceColor===null||i.isInstancedMesh&&v.instancingColor===!1&&i.instanceColor!==null||i.isInstancedMesh&&v.instancingMorph===!0&&i.morphTexture===null||i.isInstancedMesh&&v.instancingMorph===!1&&i.morphTexture!==null?b=!0:v.envMap===l?r.fog===!0&&v.fog!==a||v.numClippingPlanes!==void 0&&(v.numClippingPlanes!==gn.numPlanes||v.numIntersection!==gn.numIntersection)?b=!0:v.vertexAlphas===u&&v.vertexTangents===d&&v.morphTargets===f&&v.morphNormals===p&&v.morphColors===m&&v.morphTargetsCount===_&&v.numLightProbeGrids===mi(P.state.lightProbeGridArray)?(v.outputColorSpace!==s||v.toneMapping!==h)&&(x=!0):b=!0:b=!0:(b=!0,v.__version=r.version);let S=v.currentProgram;(b===!0||x===!0)&&(S=x===!0?gi(r,t,i,s,h):hi(r,t,i),L&&r.isNodeMaterial&&L.onUpdateProgram(r,S,v));let C=!1,w=!1,T=!1,E=S.getUniforms(),D=v.uniforms;if(H.useProgram(S.program)&&(T=w=C=!0),r.id!==fe&&(fe=r.id,w=!0),C||pe!==e){H.buffers.depth.getReversed()&&e.reversedDepth!==!0&&(e._reversedDepth=!0,e.updateProjectionMatrix()),E.setValue(z,`projectionMatrix`,e.projectionMatrix),E.setValue(z,`viewMatrix`,e.matrixWorldInverse);let t=E.map.cameraPosition;t!==void 0&&t.setValue(z,mt.setFromMatrixPosition(e.matrixWorld)),an.logarithmicDepthBuffer&&E.setValue(z,`logDepthBufFC`,2/(Math.log(e.far+1)/Math.LN2)),(r.isMeshPhongMaterial||r.isMeshToonMaterial||r.isMeshLambertMaterial||r.isMeshBasicMaterial||r.isMeshStandardMaterial||r.isShaderMaterial)&&E.setValue(z,`isOrthographic`,e.isOrthographicCamera===!0),pe!==e&&(pe=e,T=w=!0)}if(v.needsLights&&(y.state.sunShadowMap.length>0&&E.setValue(z,`sunShadowMap`,y.state.sunShadowMap,W),y.state.directionalShadowMap.length>0&&E.setValue(z,`directionalShadowMap`,y.state.directionalShadowMap,W),y.state.spotShadowMap.length>0&&E.setValue(z,`spotShadowMap`,y.state.spotShadowMap,W),y.state.pointShadowMap.length>0&&E.setValue(z,`pointShadowMap`,y.state.pointShadowMap,W)),i.isSkinnedMesh){E.setOptional(z,i,`bindMatrix`),E.setOptional(z,i,`bindMatrixInverse`);let e=i.skeleton;e&&(e.boneTexture===null&&e.computeBoneTexture(),E.setValue(z,`boneTexture`,e.boneTexture,W))}i.isBatchedMesh&&(E.setOptional(z,i,`batchingTexture`),E.setValue(z,`batchingTexture`,i._matricesTexture,W),E.setOptional(z,i,`batchingIdTexture`),E.setValue(z,`batchingIdTexture`,i._indirectTexture,W),E.setOptional(z,i,`batchingColorTexture`),i._colorsTexture!==null&&E.setValue(z,`batchingColorTexture`,i._colorsTexture,W));let O=n.morphAttributes;if((O.position!==void 0||O.normal!==void 0||O.color!==void 0)&&rr.update(i,n,S),(w||v.receiveShadow!==i.receiveShadow)&&(v.receiveShadow=i.receiveShadow,E.setValue(z,`receiveShadow`,i.receiveShadow)),(r.isMeshStandardMaterial||r.isMeshLambertMaterial||r.isMeshPhongMaterial)&&r.envMap===null&&t.environment!==null&&(D.envMapIntensity.value=t.environmentIntensity),D.dfgLUT!==void 0&&(D.dfgLUT.value=uf()),w){if(E.setValue(z,`toneMappingExposure`,I.toneMappingExposure),v.needsLights&&ua(D,T),a&&r.fog===!0&&pn.refreshFogUniforms(D,a),pn.refreshMaterialUniforms(D,r,rt,nt,P.state.transmissionRenderTarget[e.id]),v.needsLights&&v.numLightProbeGrids>0){let e=j,t=0;for(let n of P.state.lightProbeGridArray)n.texture!==null&&(e.textures[t]=n.texture,e.min[t]=n.boundingBox.min,e.max[t]=n.boundingBox.max,e.resolution[t]=n.resolution,t++);for(let n in e)e[n].length=t;D.probesSH.value=e.textures,D.probesMin.value=e.min,D.probesMax.value=e.max,D.probesResolution.value=e.resolution}el.upload(z,_i(v),D,W)}if(r.isShaderMaterial&&r.uniformsNeedUpdate===!0&&(el.upload(z,_i(v),D,W),r.uniformsNeedUpdate=!1),r.isSpriteMaterial&&E.setValue(z,`center`,i.center),E.setValue(z,`modelViewMatrix`,i.modelViewMatrix),E.setValue(z,`normalMatrix`,i.normalMatrix),E.setValue(z,`modelMatrix`,i.matrixWorld),r.uniformsGroups!==void 0){let e=r.uniformsGroups;for(let t=0,n=e.length;t<n;t++){let n=e[t];ur.update(n,S),ur.bind(n,S)}}return S}function ua(e,t){e.ambientLightColor.needsUpdate=t,e.lightProbe.needsUpdate=t,e.sunLights.needsUpdate=t,e.sunLightShadows.needsUpdate=t,e.directionalLights.needsUpdate=t,e.directionalLightShadows.needsUpdate=t,e.pointLights.needsUpdate=t,e.pointLightShadows.needsUpdate=t,e.spotLights.needsUpdate=t,e.spotLightShadows.needsUpdate=t,e.rectAreaLights.needsUpdate=t,e.hemisphereLights.needsUpdate=t}this.getActiveCubeFace=function(){return le},this.getActiveMipmapLevel=function(){return de},this.getRenderTarget=function(){return R},this.setRenderTargetTextures=function(e,t,n){let r=U.get(e);r.__autoAllocateDepthBuffer=e.resolveDepthBuffer===!1,r.__autoAllocateDepthBuffer===!1&&(r.__useRenderToTexture=!1),U.get(e.texture).__webglTexture=t,U.get(e.depthTexture).__webglTexture=r.__autoAllocateDepthBuffer?void 0:n,r.__hasExternalTextures=!0},this.setRenderTargetFramebuffer=function(e,t){let n=U.get(e);n.__webglFramebuffer=t,n.__useDefaultFramebuffer=t===void 0},this.setRenderTarget=function(e,t=0,n=0){R=e,le=t,de=n;let r=null,i=!1,a=!1;if(e){let o=U.get(e);if(o.__useDefaultFramebuffer!==void 0){H.bindFramebuffer(z.FRAMEBUFFER,o.__webglFramebuffer),me.copy(e.viewport),he.copy(e.scissor),ge=e.scissorTest,H.viewport(me),H.scissor(he),H.setScissorTest(ge),fe=-1;return}if(o.__webglFramebuffer===void 0)W.setupRenderTarget(e);else if(o.__hasExternalTextures)W.rebindTextures(e,U.get(e.texture).__webglTexture,U.get(e.depthTexture).__webglTexture);else if(e.depthBuffer){let t=e.depthTexture;if(o.__boundDepthTexture!==t){if(t!==null&&U.has(t)&&(e.width!==t.image.width||e.height!==t.image.height))throw Error(`THREE.WebGLRenderer: Attached DepthTexture is initialized to the incorrect size.`);W.setupDepthRenderbuffer(e)}}let s=e.texture;(s.isData3DTexture||s.isDataArrayTexture||s.isCompressedArrayTexture)&&(a=!0);let c=U.get(e).__webglFramebuffer;e.isWebGLCubeRenderTarget?(r=Array.isArray(c[t])?c[t][n]:c[t],i=!0):r=e.samples>0&&W.useMultisampledRTT(e)===!1?U.get(e).__webglMultisampledFramebuffer:Array.isArray(c)?c[n]:c,me.copy(e.viewport),he.copy(e.scissor),ge=e.scissorTest}else me.copy(ot).multiplyScalar(rt).floor(),he.copy(st).multiplyScalar(rt).floor(),ge=ct;if(n!==0&&(r=oe),H.bindFramebuffer(z.FRAMEBUFFER,r)&&H.drawBuffers(e,r),H.viewport(me),H.scissor(he),H.setScissorTest(ge),i){let r=U.get(e.texture);z.framebufferTexture2D(z.FRAMEBUFFER,z.COLOR_ATTACHMENT0,z.TEXTURE_CUBE_MAP_POSITIVE_X+t,r.__webglTexture,n)}else if(a){let r=t;for(let t=0;t<e.textures.length;t++){let i=U.get(e.textures[t]);z.framebufferTextureLayer(z.FRAMEBUFFER,z.COLOR_ATTACHMENT0+t,i.__webglTexture,n,r)}}else if(e!==null&&n!==0){let t=U.get(e.texture);z.framebufferTexture2D(z.FRAMEBUFFER,z.COLOR_ATTACHMENT0,z.TEXTURE_2D,t.__webglTexture,n)}fe=-1};function da(e){let t=U.get(e);return(t.__readFormat!==e.format||t.__readType!==e.type)&&(t.__readFormat=e.format,t.__readType=e.type,t.__formatReadable=an.textureFormatReadable(e.format),t.__typeReadable=an.textureTypeReadable(e.type)),t}this.readRenderTargetPixels=function(e,t,n,r,i,a,o,s=0){if(!(e&&e.isWebGLRenderTarget)){N(`WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.`);return}let c=U.get(e).__webglFramebuffer;if(e.isWebGLCubeRenderTarget&&o!==void 0&&(c=c[o],Array.isArray(c)&&(c=c[0])),c){H.bindFramebuffer(z.FRAMEBUFFER,c);try{let o=e.textures[s],c=o.format,l=o.type;e.textures.length>1&&z.readBuffer(z.COLOR_ATTACHMENT0+s);let u=da(o);if(u.__formatReadable===!1){N(`WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.`);return}if(u.__typeReadable===!1){N(`WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.`);return}t>=0&&t<=e.width-r&&n>=0&&n<=e.height-i&&z.readPixels(t,n,r,i,K.convert(c),K.convert(l),a)}finally{let e=R===null?null:U.get(R).__webglFramebuffer;H.bindFramebuffer(z.FRAMEBUFFER,e)}}},this.readRenderTargetPixelsAsync=async function(e,t,n,r,i,a,o,s=0){if(!(e&&e.isWebGLRenderTarget))throw Error(`THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.`);let c=U.get(e).__webglFramebuffer;if(e.isWebGLCubeRenderTarget&&o!==void 0&&(c=c[o],Array.isArray(c)&&(c=c[0])),c){if(t>=0&&t<=e.width-r&&n>=0&&n<=e.height-i){H.bindFramebuffer(z.FRAMEBUFFER,c);let o=e.textures[s],l=o.format,u=o.type;e.textures.length>1&&z.readBuffer(z.COLOR_ATTACHMENT0+s);let d=da(o);if(d.__formatReadable===!1)throw Error(`THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in RGBA or implementation defined format.`);if(d.__typeReadable===!1)throw Error(`THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in UnsignedByteType or implementation defined type.`);let f=z.createBuffer();z.bindBuffer(z.PIXEL_PACK_BUFFER,f),z.bufferData(z.PIXEL_PACK_BUFFER,a.byteLength,z.STREAM_READ),z.readPixels(t,n,r,i,K.convert(l),K.convert(u),0),z.bindBuffer(z.PIXEL_PACK_BUFFER,null);let p=R===null?null:U.get(R).__webglFramebuffer;H.bindFramebuffer(z.FRAMEBUFFER,p);let m=z.fenceSync(z.SYNC_GPU_COMMANDS_COMPLETE,0);return z.flush(),await cn(z,m,4),z.bindBuffer(z.PIXEL_PACK_BUFFER,f),z.getBufferSubData(z.PIXEL_PACK_BUFFER,0,a),z.bindBuffer(z.PIXEL_PACK_BUFFER,null),z.deleteBuffer(f),z.deleteSync(m),a}throw Error(`THREE.WebGLRenderer.readRenderTargetPixelsAsync: requested read bounds are out of range.`)}},this.copyFramebufferToTexture=function(e,t=null,n=0){let r=2**-n,i=Math.floor(e.image.width*r),a=Math.floor(e.image.height*r),o=t===null?0:t.x,s=t===null?0:t.y;W.setTexture2D(e,0),z.copyTexSubImage2D(z.TEXTURE_2D,n,0,0,o,s,i,a),H.unbindTexture()},this.copyTextureToTexture=function(e,t,n=null,r=null,i=0,a=0){let o,s,c,l,u,d,f,p,m,h=e.isCompressedTexture?e.mipmaps[a]:e.image;if(n!==null)o=n.max.x-n.min.x,s=n.max.y-n.min.y,c=n.isBox3?n.max.z-n.min.z:1,l=n.min.x,u=n.min.y,d=n.isBox3?n.min.z:0;else{let t=2**-i;o=Math.floor(h.width*t),s=Math.floor(h.height*t),c=e.isDataArrayTexture?h.depth:e.isData3DTexture?Math.floor(h.depth*t):1,d=u=l=0}r===null?m=p=f=0:(f=r.x,p=r.y,m=r.z);let g=K.convert(t.format),_=K.convert(t.type),v;t.isData3DTexture?(W.setTexture3D(t,0),v=z.TEXTURE_3D):t.isDataArrayTexture||t.isCompressedArrayTexture?(W.setTexture2DArray(t,0),v=z.TEXTURE_2D_ARRAY):(W.setTexture2D(t,0),v=z.TEXTURE_2D),H.activeTexture(z.TEXTURE0),H.pixelStorei(z.UNPACK_FLIP_Y_WEBGL,t.flipY),H.pixelStorei(z.UNPACK_PREMULTIPLY_ALPHA_WEBGL,t.premultiplyAlpha),H.pixelStorei(z.UNPACK_ALIGNMENT,t.unpackAlignment);let y=H.getParameter(z.UNPACK_ROW_LENGTH),b=H.getParameter(z.UNPACK_IMAGE_HEIGHT),x=H.getParameter(z.UNPACK_SKIP_PIXELS),S=H.getParameter(z.UNPACK_SKIP_ROWS),C=H.getParameter(z.UNPACK_SKIP_IMAGES);H.pixelStorei(z.UNPACK_ROW_LENGTH,h.width),H.pixelStorei(z.UNPACK_IMAGE_HEIGHT,h.height),H.pixelStorei(z.UNPACK_SKIP_PIXELS,l),H.pixelStorei(z.UNPACK_SKIP_ROWS,u),H.pixelStorei(z.UNPACK_SKIP_IMAGES,d);let w=e.isDataArrayTexture||e.isData3DTexture,T=t.isDataArrayTexture||t.isData3DTexture;if(e.isDepthTexture){let n=U.get(e),r=U.get(t),h=U.get(n.__renderTarget),g=U.get(r.__renderTarget);H.bindFramebuffer(z.READ_FRAMEBUFFER,h.__webglFramebuffer),H.bindFramebuffer(z.DRAW_FRAMEBUFFER,g.__webglFramebuffer);for(let n=0;n<c;n++)w&&(z.framebufferTextureLayer(z.READ_FRAMEBUFFER,z.COLOR_ATTACHMENT0,U.get(e).__webglTexture,i,d+n),z.framebufferTextureLayer(z.DRAW_FRAMEBUFFER,z.COLOR_ATTACHMENT0,U.get(t).__webglTexture,a,m+n)),z.blitFramebuffer(l,u,l+o,u+s,f,p,f+o,p+s,z.DEPTH_BUFFER_BIT,z.NEAREST);H.bindFramebuffer(z.READ_FRAMEBUFFER,null),H.bindFramebuffer(z.DRAW_FRAMEBUFFER,null)}else if(i!==0||e.isRenderTargetTexture||U.has(e)){let n=U.get(e),r=U.get(t);H.bindFramebuffer(z.READ_FRAMEBUFFER,se),H.bindFramebuffer(z.DRAW_FRAMEBUFFER,ce);for(let e=0;e<c;e++)w?z.framebufferTextureLayer(z.READ_FRAMEBUFFER,z.COLOR_ATTACHMENT0,n.__webglTexture,i,d+e):z.framebufferTexture2D(z.READ_FRAMEBUFFER,z.COLOR_ATTACHMENT0,z.TEXTURE_2D,n.__webglTexture,i),T?z.framebufferTextureLayer(z.DRAW_FRAMEBUFFER,z.COLOR_ATTACHMENT0,r.__webglTexture,a,m+e):z.framebufferTexture2D(z.DRAW_FRAMEBUFFER,z.COLOR_ATTACHMENT0,z.TEXTURE_2D,r.__webglTexture,a),i===0?T?z.copyTexSubImage3D(v,a,f,p,m+e,l,u,o,s):z.copyTexSubImage2D(v,a,f,p,l,u,o,s):z.blitFramebuffer(l,u,l+o,u+s,f,p,f+o,p+s,z.COLOR_BUFFER_BIT,z.NEAREST);H.bindFramebuffer(z.READ_FRAMEBUFFER,null),H.bindFramebuffer(z.DRAW_FRAMEBUFFER,null)}else T?e.isDataTexture||e.isData3DTexture?z.texSubImage3D(v,a,f,p,m,o,s,c,g,_,h.data):t.isCompressedArrayTexture?z.compressedTexSubImage3D(v,a,f,p,m,o,s,c,g,h.data):z.texSubImage3D(v,a,f,p,m,o,s,c,g,_,h):e.isDataTexture?z.texSubImage2D(z.TEXTURE_2D,a,f,p,o,s,g,_,h.data):e.isCompressedTexture?z.compressedTexSubImage2D(z.TEXTURE_2D,a,f,p,h.width,h.height,g,h.data):z.texSubImage2D(z.TEXTURE_2D,a,f,p,o,s,g,_,h);H.pixelStorei(z.UNPACK_ROW_LENGTH,y),H.pixelStorei(z.UNPACK_IMAGE_HEIGHT,b),H.pixelStorei(z.UNPACK_SKIP_PIXELS,x),H.pixelStorei(z.UNPACK_SKIP_ROWS,S),H.pixelStorei(z.UNPACK_SKIP_IMAGES,C),a===0&&t.generateMipmaps===!0&&t.mipmapsAutoUpdate===!0&&z.generateMipmap(v),H.unbindTexture()},this.initRenderTarget=function(e){U.get(e).__webglFramebuffer===void 0&&W.setupRenderTarget(e)},this.initTexture=function(e){e.isCubeTexture?W.setTextureCube(e,0):e.isData3DTexture?W.setTexture3D(e,0):e.isDataArrayTexture||e.isCompressedArrayTexture?W.setTexture2DArray(e,0):W.setTexture2D(e,0),H.unbindTexture()},this.resetState=function(){le=0,de=0,R=null,H.reset(),q.reset()},typeof __THREE_DEVTOOLS__<`u`&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent(`observe`,{detail:this}))}get coordinateSystem(){return u}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(e){this._outputColorSpace=e;let t=this.getContext();t.drawingBufferColorSpace=B._getDrawingBufferColorSpace(e),t.unpackColorSpace=B._getUnpackColorSpace()}},ff=`./assets/`,pf={float32:Float32Array,int16:Int16Array,uint16:Uint16Array,uint8:Uint8Array,uint32:Uint32Array};function mf({meta:e,buf:t},n){let r=e[n],i=pf[r?.t],a=i?.BYTES_PER_ELEMENT,o=e[n.slice(0,n.lastIndexOf(`.`))+`.position`]?.n;return!a||![r.o,r.n,r.c].every(e=>Number.isInteger(e))||r.o<0||r.n<1||r.c<1||r.c>4||r.o%a||r.o+r.n*r.c*a>t.byteLength?!1:n.endsWith(`.index`)?(i===Uint32Array||i===Uint16Array)&&r.c===1&&r.n%3==0&&new i(t,r.o,r.n).every(e=>e<o):r.n===o}async function hf(e,t={}){let n=async t=>{let n=await fetch(`${ff}${e}.${t}`);if(n.ok===!1)throw Error(`${e}.${t}: ${n.status}`);return n},[r,i]=await Promise.all([n(`json`).then(e=>e.json()),n(`bin`).then(e=>e.arrayBuffer())]),{bones:a,...o}=r,s={meta:o,bones:a??[],buf:i},c=Object.keys(t).find(e=>{let n=s.meta[e];return!n||`${n.t} ${n.c} ${n.norm}`!==t[e]})??Object.keys(o).find(e=>!mf(s,e));if(c!==void 0)throw Error(`${e}: ${c}`);return s}function gf(e,t){let n=new ie;for(let r in e.meta){if(!r.startsWith(t+`.`))continue;let{o:i,n:a,c:o,t:s,norm:c}=e.meta[r],l=new pf[s](e.buf,i,a*o),u=r.slice(t.length+1),d=new _(l,o,c);u===`index`?n.setIndex(d):n.setAttribute(u,d)}return n}var _f=e=>new Promise(t=>{if(typeof Image>`u`){t(null);return}let n=new Image;n.onload=()=>t(n),n.onerror=()=>{console.warn(`${e} okunamadı`),t(null)},n.src=ff+e}),ep=new dt;async function tp(t,n=!1,r=!1,i=8){let a=await ep.loadAsync(ff+t);return a.flipY=!1,a.colorSpace=n?ue:``,a.anisotropy=i,r&&(a.wrapS=a.wrapT=e),a}var np={keeper:{lean:0,arms:1,elbow:0,wide:0,up:0,round:0},stopper:{lean:-3,arms:.88,elbow:-5,wide:9,up:3,round:-3},sweeper:{lean:-4,arms:.92,elbow:-6,wide:3,up:0,round:-2},back:{lean:3,arms:1.12,elbow:7,wide:0,up:0,round:2},winger:{lean:1,arms:1.05,elbow:17,wide:0,up:3,round:3},star:{lean:-3,arms:.95,elbow:-4,wide:11,up:-2,round:0},playmaker:{lean:-6,arms:.78,elbow:-13,wide:4,up:-2,round:-3},engine:{lean:6,arms:1.12,elbow:9,wide:6,up:4,round:5},runner:{lean:5,arms:1.24,elbow:3,wide:0,up:0,round:0},target:{lean:-4,arms:.95,elbow:-3,wide:12,up:4,round:-4}},J=(e,t,n)=>({as:e,height:t,bulk:n,carriage:np[e]}),rp=(e,t,n=e.cast??0)=>e.faces?.[t]??t+n*11+e.name.length*31,ip=[[J(`keeper`,1.04,1.02),J(`back`,.99,1),J(`stopper`,1.045,1.04),J(`sweeper`,1.02,1),J(`back`,.985,1.01),J(`winger`,.97,.985),J(`engine`,1.005,1.03),J(`playmaker`,1,.99),J(`star`,.98,.985),J(`target`,1.05,1.035),J(`runner`,1.01,.995)],[J(`keeper`,1.05,1),J(`back`,.975,.99),J(`sweeper`,1.01,1.01),J(`stopper`,1.05,1.035),J(`back`,.98,.985),J(`star`,.985,.98),J(`engine`,1,1.025),J(`playmaker`,.985,.985),J(`winger`,.965,.98),J(`target`,1.045,1.04),J(`runner`,1.005,.99)],[J(`keeper`,1.05,1.03),J(`back`,.975,.995),J(`stopper`,1.03,1.03),J(`sweeper`,1.005,.995),J(`back`,.99,1.02),J(`winger`,.965,.98),J(`engine`,.995,1.015),J(`playmaker`,.985,.985),J(`star`,.975,.985),J(`runner`,.995,.985),J(`target`,1.035,1.035)],[J(`keeper`,1.05,1.04),J(`back`,1,1),J(`stopper`,1.05,1.04),J(`sweeper`,1.03,1.005),J(`back`,.995,1.005),J(`star`,.985,.99),J(`engine`,1.025,1.035),J(`playmaker`,1.005,.99),J(`winger`,.975,.99),J(`target`,1.05,1.03),J(`runner`,1.01,1)],[J(`keeper`,1.05,1.03),J(`back`,.995,1.015),J(`sweeper`,1.025,1.01),J(`stopper`,1.05,1.04),J(`back`,.99,1.01),J(`winger`,.975,.985),J(`playmaker`,1.01,.985),J(`engine`,1.015,1.03),J(`star`,.985,.98),J(`runner`,1.015,1),J(`target`,1.05,1.04)],[J(`keeper`,1.05,1.02),J(`back`,.985,1.005),J(`stopper`,1.05,1.035),J(`sweeper`,1.025,1.005),J(`back`,.99,.995),J(`winger`,.975,.98),J(`engine`,1.01,1.02),J(`playmaker`,1,.985),J(`star`,.98,.985),J(`target`,1.05,1.04),J(`runner`,1.015,.99)],[J(`keeper`,1.04,1.04),J(`back`,.98,1.01),J(`stopper`,1.045,1.04),J(`sweeper`,1.015,1.01),J(`back`,.995,1),J(`star`,.985,.98),J(`engine`,1.005,1.035),J(`playmaker`,.99,.985),J(`winger`,.97,.99),J(`runner`,1.005,.985),J(`target`,1.045,1.035)],[J(`keeper`,1.045,1.01),J(`back`,.98,.99),J(`sweeper`,1.01,1.005),J(`stopper`,1.05,1.03),J(`back`,.985,1),J(`winger`,.965,.98),J(`engine`,1,1.03),J(`playmaker`,1.005,.985),J(`star`,.975,.985),J(`target`,1.04,1.035),J(`runner`,1.01,.995)]],ap=e=>[1,3,5].map(t=>parseInt(e.slice(t,t+2),16)),op=(e,t)=>{let n=ap(t);return Math.hypot(...ap(e).map((e,t)=>e-n[t]))},sp=e=>{let[t,n,r]=ap(e);return t*.299+n*.587+r*.114>165},cp=`#e9eef3`,lp=e=>e.own??e.kit,up=new Map,dp=(e,t,n)=>{if(t===e.kit&&n===e.gk)return e;let r=`${e.name} ${t.shirt} ${n.shirt}`,i=up.get(r);return i||up.set(r,i={...e,kit:t,gk:n,own:e.kit}),i};function fp(e,t,n,r=[]){let i=(e,t)=>Math.min(op(e.shirt,t.shirt)/130,...n?[e,t].map(e=>op(e.shirt,cp)/90):[]),a=[[e.kit,t.kit],[e.kit,t.alt],[e.alt,t.kit],[e.alt,t.alt]],[o,s]=a.find(([e,t])=>i(e,t)>=1)??a.reduce((e,t)=>i(...t)>i(...e)?t:e),c=(e,...t)=>t.every(t=>op(e.shirt,t.shirt)>=130),l=(e,t)=>c(e,o,s)?e:r.find(e=>c(e,o,s,t))??r.find(e=>c(e,o,s))??e,u=l(e.gk,t.gk);return[dp(e,o,u),dp(t,s,l(t.gk,u))]}var pp=(e,t,n=t)=>({shirt:e,shirt2:n,accent:t,shorts:`#0d1016`,socks:`#0d1016`,sockBand:e,number:t,pattern:`referee`}),mp=[pp(`#e9ff3a`,`#0d1016`),pp(`#16191f`,`#e9eef3`,`#2b313b`),pp(`#5cc8ff`,`#0d1016`)],hp=(e,t)=>mp.find(n=>[e,t].every(e=>!e.shirt||op(n.shirt,e.shirt)>=130))??mp[0],gp={IN:.056,OUT:.144,LOW:1.232,TOP:1.342},_p={X:.1,Y:1.281,R:.018},em={TIP:1.408,TOP:1.55,WIDE:.39},tm={FRONT:[[.05,1.46],[.1,1.4447],[.158,1.4268]],BACK:[[.05,1.447],[.1,1.4345],[.159,1.4198]],SPAN:.1433,RISE:1.56},nm=`#0d1016`,rm=`#f4f6f8`,im=`#ffc53d`,am=`#aab2bb`;function om(e,t,n){let r=sp(t.shirt),i=e=>r?`rgba(13,16,22,${e.toFixed(3)})`:`rgba(255,255,255,${(e*.8).toFixed(3)})`,a=(t,n,r,i,a)=>e([t,n,r,n,r,i,t,i],a),o=([t,n],[r,i],a,o)=>{let s=a/2/Math.hypot(r-t,i-n),c=(n-i)*s,l=(r-t)*s;e([t+c,n+l,r+c,i+l,r-c,i-l,t-c,n-l],o)},s=(e,t)=>{for(let n=1;n<e.length;n++){let[r,i]=e[n-1],[a,s]=e[n],c=Math.max(1,Math.round(Math.hypot(a-r,s-i)/.0056)),l=e=>[r+(a-r)*e/c,i+(s-i)*e/c];for(let e=0;e<c;e++)o(l(e+.2),l(e+.8),.0013,t)}};for(let t=.68;t<1.32;t+=.026)e([-.45,t+.18,0,t,.45,t+.18,.45,t+.188,0,t+.008,-.45,t+.188],i(.08*(1.32-t)/.64));let c=n?tm.BACK:tm.FRONT,l=[...[...c].reverse().map(([e,t])=>[-e,t]),...c];if(e([...l.flat(),tm.SPAN,tm.RISE,-tm.SPAN,tm.RISE],i(.09)),e([...l.flatMap(([e,t])=>[e,t-8e-4]),...[...l].reverse().flatMap(([e,t])=>[e,t-.0056+.022*Math.abs(e)])],t.accent),n)return;let{TIP:u,TOP:d,WIDE:f}=em,p=e=>(d-u-e)*f,m=(t,n)=>e([-p(t),d,0,u+t,p(t),d],n),h=(t,n,r)=>e([-p(t),d,0,u+t,p(t),d,p(n),d,0,u+n,-p(n),d],r);s([[-p(-.009),d],[0,u-.009],[p(-.009),d]],i(.42)),m(0,t.accent),m(.008,t.shirt2),h(.016,.02,`rgba(255,255,255,0.12)`),h(.027,.031,`rgba(255,255,255,0.08)`);let g=u+.02;a(-.0035,g,.0035,d,`rgba(255,255,255,0.07)`);for(let e=1;g+e*.0034<1.5;e++){let t=g+e*.0034,n=e%2?5e-4:-5e-4;a(n-.0018,t,n+.0018,t+.0018,am)}a(-.003,g,.003,g+.0026,am),a(-.0032,1.476,.0032,1.484,rm),e([-.0018,1.477,-.0028,1.464,0,1.461,.0028,1.464,.0018,1.477],r?t.shirt:t.accent);let{IN:_,OUT:v,LOW:y}=gp,b=.009,x=.014;for(let n of[1,-1]){let r=e=>[[_+e,gp.TOP],[_+e,y+x],[_+x,y+e],[v-x,y+e],[v-e,y+x],[v-e,gp.TOP]].map(([e,t])=>[n*e,t]),c=r(0);e(c.flatMap(([e,t])=>[e,t]),i(.05));for(let e=1;e<c.length;e++)o(c[e-1],c[e],.0016,i(.34));s(r(.0045),i(.42)),a(n*_,gp.TOP-b-.003,n*v,gp.TOP-b,i(.16)),a(n*(_-.001),gp.TOP-b,n*(v+.001),gp.TOP,t.accent),s([[n*(_+.003),gp.TOP-b/2],[n*(v-.003),gp.TOP-b/2]],t.shirt)}let{X:S,Y:C,R:w}=_p,T=(e,t)=>[S+e*Math.cos(t),C+e*Math.sin(t)],E=(t,n,r=0,i=Math.PI*2)=>e(Array.from({length:41},(e,n)=>T(t,r+(i-r)*n/40)).flat(),n),D=(e,t,n,r)=>{for(let i=0;i<e;i++){let a=i/e*Math.PI*2;o(T(t,a),T(n,a),9e-4,r)}};E(w,nm),D(32,w-.0022,w-2e-4,`rgba(255,255,255,0.3)`),E(w-.0026,im),D(28,w-.0046,w-.0028,`rgba(90,50,0,0.4)`),E(w-.0048,nm);let O=.0115;E(O,rm,Math.PI/2,Math.PI*1.5);for(let e=-4;e<=4;e++){let t=e*.0024,n=Math.sqrt(O*O-t*t)-5e-4;o([S-n,C+t],[S-8e-4,C+t],9e-4,`rgba(13,16,22,0.22)`),o([S+8e-4,C+t],[S+n,C+t],9e-4,`rgba(255,255,255,0.2)`)}E(.0046,nm),E(.0034,im)}var sm=[`#f4f6f8`,`#10131a`,`#f0e22c`,`#ff4a1c`,`#25d6c4`,`#f04c9a`,`#d8ff2e`],cm=(e,t,n=`#ffffff`)=>({shirt:e,shirt2:t,accent:`#0b0f14`,shorts:t,socks:e,sockBand:t,number:n,pattern:`claw`}),lm=[{name:`ŞİMŞEK`,short:`ŞMK`,city:`İSTANBUL`,motto:{tr:`Gök gürler, biz söyleriz`,en:`Thunder rolls, we sing along`},cheer:`ŞİMŞEK ÇAKTI!`,cast:0,squad:ip[0],boots:sm,gk:cm(`#6eeb46`,`#0c3310`,`#0c3310`),skin:[1,2,1,3,2,1,2,3,1,2,2],kit:{shirt:`#c5081c`,shirt2:`#f6f3ee`,accent:`#ffb81c`,shorts:`#f3f1ec`,socks:`#c5081c`,sockBand:`#f6f3ee`,number:`#ffffff`,pattern:`bolt`,word:`red`},alt:{shirt:`#f6f3ee`,shirt2:`#c5081c`,accent:`#ffb81c`,shorts:`#c5081c`,socks:`#f6f3ee`,sockBand:`#c5081c`,number:`#c5081c`,pattern:`bolt`,word:`white`},players:[`KAYA`,`ÇINAR`,`DEMİR`,`POYRAZ`,`TUNA`,`YAMAN`,`ATEŞ`,`BORA`,`ALAZ`,`DORUK`,`RÜZGAR`]},{name:`TORMENTA`,short:`TOR`,city:`RIO`,motto:{tr:`Dalga dalga tribünler`,en:`Wave after wave of colour`},cheer:`TORMENTA COŞTU!`,cast:1,squad:ip[1],boots:sm,gk:cm(`#8a3df0`,`#2a0f55`),skin:[4,5,3,4,2,5,3,4,5,2,4],kit:{shirt:`#08a3a0`,shirt2:`#ff6b3d`,accent:`#ffe08a`,shorts:`#2b1a5e`,socks:`#08a3a0`,sockBand:`#ff6b3d`,number:`#fff6dc`,pattern:`wave`},alt:{shirt:`#ff6b3d`,shirt2:`#08a3a0`,accent:`#ffe08a`,shorts:`#2b1a5e`,socks:`#ff6b3d`,sockBand:`#08a3a0`,number:`#2b1a5e`,pattern:`wave`,word:`orange`},players:[`ONDA`,`FAÍSCA`,`MARÉ`,`TROVÃO`,`BRISA`,`JUNCO`,`CORISCO`,`PIXEL`,`VENTO`,`FUMAÇA`,`RAIO`]},{name:`RONIN`,short:`RON`,city:`TOKYO`,motto:{tr:`Şehir uyur, tribün uyumaz`,en:`The city sleeps, the stands never do`},cheer:`RONIN DURMAZ!`,cast:1,squad:ip[2],boots:sm,gk:cm(`#ff8b1f`,`#5c2600`),skin:[1,1,2,1,1,2,1,1,2,1,1],kit:{shirt:`#1b1f6e`,shirt2:`#ff3f8e`,accent:`#7df4ff`,shorts:`#14153f`,socks:`#1b1f6e`,sockBand:`#ff3f8e`,number:`#ffffff`,pattern:`fade`,word:`blue`},alt:{shirt:`#ff3f8e`,shirt2:`#1b1f6e`,accent:`#7df4ff`,shorts:`#14153f`,socks:`#ff3f8e`,sockBand:`#1b1f6e`,number:`#ffffff`,pattern:`fade`},players:[`TETSU`,`KUMO`,`ARASHI`,`HAYATE`,`IWA`,`SORA`,`KAGE`,`RAIKO`,`TAKA`,`SHUN`,`ENJI`]},{name:`FALKEN`,short:`FLK`,city:`BERLIN`,motto:{tr:`Tek atkı, tek şarkı`,en:`One scarf, one song`},cheer:`FALKEN UÇUYOR!`,cast:1,squad:ip[3],boots:sm,gk:cm(`#a24bff`,`#2a0f55`),skin:[0,1,0,1,4,0,1,0,1,0,2],kit:{shirt:`#f4f5f7`,shirt2:`#14171d`,accent:`#d61f2c`,shorts:`#14171d`,socks:`#f4f5f7`,sockBand:`#14171d`,number:`#14171d`,pattern:`chevron`,word:`white`},alt:{shirt:`#14171d`,shirt2:`#f4f5f7`,accent:`#d61f2c`,shorts:`#14171d`,socks:`#14171d`,sockBand:`#f4f5f7`,number:`#f4f5f7`,pattern:`chevron`,word:`black`},players:[`STAHL`,`BLITZ`,`HAMMER`,`NEBEL`,`FROST`,`KRALLE`,`TURM`,`PFEIL`,`STURM`,`WOLKE`,`FUNKE`]},{name:`SIMBA CITY`,short:`SMB`,city:`NAIROBI`,motto:{tr:`Bu şehir kükrüyor`,en:`Hear the city roar`},cheer:`SIMBA KÜKREDİ!`,cast:1,squad:ip[4],boots:sm,gk:cm(`#25b7ff`,`#05304f`),skin:[5,5,4,5,5,4,5,5,4,5,5],kit:{shirt:`#0f7a4c`,shirt2:`#0a1511`,accent:`#ff9e1b`,shorts:`#0a1511`,socks:`#ff9e1b`,sockBand:`#0a1511`,number:`#ff9e1b`,pattern:`halves`,word:`green`},alt:{shirt:`#ff9e1b`,shirt2:`#0a1511`,accent:`#0f7a4c`,shorts:`#0a1511`,socks:`#0a1511`,sockBand:`#ff9e1b`,number:`#ffffff`,pattern:`halves`,word:`orange`},players:[`JIWE`,`MWAMBA`,`RADI`,`DHORUBA`,`NGURUMO`,`MOTO`,`UPEPO`,`KASI`,`CHUI`,`NYOTA`,`TAI`]},{name:`MOLEN`,short:`MOL`,city:`AMSTERDAM`,motto:{tr:`Kanaldan stada turuncu`,en:`Orange from the canals to the stands`},cheer:`DEĞİRMEN DÖNÜYOR!`,cast:5,faces:{5:3},squad:ip[5],boots:sm,gk:cm(`#3050ff`,`#0a1550`),skin:[0,1,4,0,2,5,1,0,3,1,4],kit:{shirt:`#ff8a00`,shirt2:`#123c8c`,accent:`#7cc4ff`,shorts:`#123c8c`,socks:`#ff8a00`,sockBand:`#123c8c`,number:`#ffffff`,pattern:`mill`,word:`orange`},alt:{shirt:`#123c8c`,shirt2:`#ff8a00`,accent:`#7cc4ff`,shorts:`#0d2b66`,socks:`#123c8c`,sockBand:`#ff8a00`,number:`#ffffff`,pattern:`mill`,word:`blue`},players:[`SLUIS`,`ANKER`,`MAST`,`POLDER`,`KADE`,`ZEIL`,`WIEK`,`KOMPAS`,`TULP`,`BOEI`,`VLIEGER`]},{name:`MILLBEE`,short:`BEE`,city:`MANCHESTER`,motto:{tr:`Kovan bugün dolu`,en:`The hive is full today`},cheer:`KOVAN VIZILDIYOR!`,cast:6,squad:ip[6],boots:sm,gk:cm(`#ff5fa8`,`#4a0f2e`),skin:[1,0,2,1,4,0,5,1,2,3,0],kit:{shirt:`#ffd400`,shirt2:`#1d1f24`,accent:`#ffe98f`,shorts:`#1d1f24`,socks:`#ffd400`,sockBand:`#1d1f24`,number:`#1d1f24`,pattern:`hive`,word:`yellow`},alt:{shirt:`#1d1f24`,shirt2:`#ffd400`,accent:`#ffe98f`,shorts:`#1d1f24`,socks:`#1d1f24`,sockBand:`#ffd400`,number:`#ffd400`,pattern:`hive`,word:`black`},players:[`COBBLE`,`BOBBIN`,`GIRDER`,`SLATE`,`THISTLE`,`DRIZZLE`,`PISTON`,`LOOM`,`HUMBLE`,`AMBER`,`COMET`]},{name:`ARNO`,short:`ARN`,city:`FLORANSA`,motto:{tr:`Nehir mora boyandı`,en:`The river runs purple`},cheer:`ARNO TAŞTI!`,cast:2,squad:ip[7],boots:sm,gk:cm(`#17c37b`,`#0a3d2a`),skin:[2,1,2,1,3,2,1,4,2,1,2],kit:{shirt:`#6e30ba`,shirt2:`#f4ecd8`,accent:`#f0875a`,shorts:`#f4ecd8`,socks:`#6e30ba`,sockBand:`#f4ecd8`,number:`#ffffff`,pattern:`dome`,word:`purple`},alt:{shirt:`#f4ecd8`,shirt2:`#6e30ba`,accent:`#f0875a`,shorts:`#6e30ba`,socks:`#f4ecd8`,sockBand:`#6e30ba`,number:`#6e30ba`,pattern:`dome`,word:`white`},players:[`PONTE`,`LAURO`,`MARMO`,`TORRE`,`SALVIA`,`GRILLO`,`BRONZO`,`LUME`,`RONDINE`,`PINETO`,`FAVILLA`]}],um=1024,dm=820,fm=e=>(e+.45)/.9*um,pm=e=>(1-(e-.84)/.72)*dm,mm={mill:[[[-22,-22],[-16,-28],[22,10],[16,16]],[[22,-22],[16,-28],[-22,10],[-16,16]]],hive:[[[0,-28],[21,-16],[21,8],[0,20],[-21,8],[-21,-16]]],dome:[[[-20,4],[-16,-10],[-4,-20],[-4,-28],[4,-28],[4,-20],[16,-10],[20,4]],[[-20,9],[20,9],[16,16],[-16,16]]]};function hm(e){let t=document.createElement(`canvas`);t.width=um*2,t.height=dm;let n=t.getContext(`2d`);for(let t of[0,1]){n.save(),n.beginPath(),n.rect(t*um,0,um,dm),n.clip(),n.translate(t*um,0),n.fillStyle=e.shirt,n.fillRect(0,0,um,dm);let r=(e,t)=>{n.fillStyle=t,n.beginPath();for(let t=0;t<e.length;t+=2)n.lineTo(fm(e[t]),pm(e[t+1]));n.closePath(),n.fill()};if(e.pattern===`bolt`){if(!t){let t=[-.2,1.5,.02,1.27,-.035,1.235,.22,.9,.22,1.02,.075,1.225,.125,1.255,-.1,1.5];r(t.map((e,t)=>e+(t%2?-.012:.012)),`rgba(60,0,8,.55)`),r(t,e.shirt2),n.strokeStyle=e.accent,n.lineWidth=5,n.stroke()}for(let e=0;e<26;e++)n.fillStyle=`rgba(0,0,0,${.02+e%2*.05})`,n.fillRect(e*um/26,0,um/52,dm)}else if(e.pattern===`wave`)for(let t=0;t<3;t++){n.fillStyle=t===1?e.accent:e.shirt2,n.beginPath();let r=1.245-t*.055,i=t===1?.018:.036;for(let e=-.45;e<=.46;e+=.01)n.lineTo(fm(e),pm(r+.03*Math.sin(e*15+t*.35)));for(let e=.46;e>=-.45;e-=.01)n.lineTo(fm(e),pm(r-i+.03*Math.sin(e*15+t*.35)));n.fill()}else if(e.pattern===`fade`){let t=n.createLinearGradient(0,pm(1.22),0,pm(.86));t.addColorStop(0,e.shirt),t.addColorStop(1,e.shirt2),n.fillStyle=t,n.fillRect(0,pm(1.22),um,dm),n.globalAlpha=.28,n.fillStyle=e.accent;for(let e=0;e<260;e++){let t=1.22-(e*.618%1)**.7*.36,r=e*.7548%1*.9-.45,i=.004+.012*(1.22-t)*3;n.save(),n.translate(fm(r),pm(t)),n.rotate(.785),n.fillRect(-i*600,-i*600,i*1200,i*1200),n.restore()}n.globalAlpha=1}else if(e.pattern===`chevron`)for(let t=0;t<3;t++){let n=1.33-t*.062,i=.034-t*.008;r([-.45,n+.12,0,n-.05,.45,n+.12,.45,n+.12-i,0,n-.05-i,-.45,n+.12-i],t===1?e.accent:e.shirt2)}else if(e.pattern===`halves`){let i=t?1:-1;r([0,1.6,i*.5,1.6,i*.5,.8,0,.8],e.shirt2),r([-.012,1.6,.012,1.6,.012,.8,-.012,.8],e.accent),n.globalAlpha=.16;for(let e=0;e<12;e++){let t=.86+e*.06;r([-.45,t,0,t+.03,.45,t,.45,t+.008,0,t+.038,-.45,t+.008],`#ffffff`)}n.globalAlpha=1}else if(e.pattern===`mill`){if(!t){n.save(),n.translate(fm(0),pm(1.155)),n.rotate(Math.PI/4);for(let t=0;t<4;t++){n.rotate(Math.PI/2),n.fillStyle=`#ffffff`,n.fillRect(6,52,58,168),n.fillStyle=e.shirt2,n.fillRect(-7,0,14,226),n.fillRect(60,52,6,168);for(let e=0;e<5;e++)n.fillRect(0,52+e*40.5,64,6)}n.fillStyle=e.accent,n.fillRect(-19,-19,38,38),n.restore()}for(let t=0;t<2;t++){let r=.955-t*.045,i=t?.03:.012;n.fillStyle=t?e.shirt2:e.accent,n.beginPath();for(let e=-.45;e<=.46;e+=.01)n.lineTo(fm(e),pm(r+.009*Math.sin(e*42)));for(let e=.46;e>=-.45;e-=.01)n.lineTo(fm(e),pm(r-i+.009*Math.sin(e*42)));n.fill()}}else if(e.pattern===`hive`){n.strokeStyle=e.shirt2,n.lineWidth=5;for(let e=0;e<7;e++)for(let r=-6;r<=6;r++){let i=(r+e%2/2)*.078,a=1.54-e*.0675;n.globalAlpha=(.42-e*.05)*(t?.6:1),n.beginPath();for(let e=0;e<6;e++){let t=(e+.5)*Math.PI/3;n.lineTo(fm(i+.045*Math.cos(t)),pm(a+.045*Math.sin(t)))}n.closePath(),n.stroke()}n.globalAlpha=1;for(let[t,n]of[[1.07,.02],[1.025,.034],[.965,.055]])r([-.45,t,.45,t,.45,t-n,-.45,t-n],e.shirt2)}else if(e.pattern===`dome`){n.strokeStyle=e.shirt2,n.lineWidth=7,n.globalAlpha=t?.3:.75;for(let e=-4;e<=4;e++){n.beginPath();for(let t=0;t<=16;t++){let r=t/16*(Math.PI/2);n.lineTo(fm(e*.085*Math.sin(r)),pm(1.05+.47*Math.cos(r)))}n.stroke()}n.globalAlpha=1,r([-.45,1.055,.45,1.055,.45,1.03,-.45,1.03],e.shirt2),r([-.45,.965,.45,.965,.45,.953,-.45,.953],e.shirt2);for(let t=-6;t<=6;t++){let n=t*.068;r([n-.013,.98,n-.013,1.005,n,1.017,n+.013,1.005,n+.013,.98],e.accent)}}else if(e.pattern===`referee`)om(r,e,!!t);else for(let t=0;t<4;t++){let n=-.21+t*.12;r([n,1.44,n+.045,1.42,n+.13,.96,n+.1,.9,n+.07,1.16],e.shirt2)}n.globalAlpha=.035,n.fillStyle=`#000`;for(let e=0;e<dm;e+=4)n.fillRect(0,e,um,1.5);if(n.globalAlpha=1,!t&&e.pattern!==`referee`){n.save(),n.translate(fm(.092),pm(1.335)),n.fillStyle=e.accent,n.strokeStyle=`#fff`,n.lineWidth=5,n.beginPath(),n.moveTo(-32,-34),n.lineTo(32,-34),n.lineTo(32,10),n.lineTo(0,42),n.lineTo(-32,10),n.closePath(),n.fill(),n.stroke(),n.fillStyle=e.shirt===`#f4f5f7`?`#14171d`:e.shirt;for(let t of mm[e.pattern]??[[[6,-26],[-16,8],[-2,8],[-8,30],[16,-6],[2,-6]]])n.beginPath(),t.forEach(([e,t])=>n.lineTo(e,t)),n.fill();n.restore(),n.save(),n.translate(fm(-.092),pm(1.342)),n.strokeStyle=e.number,n.lineWidth=7,n.beginPath(),n.moveTo(-24,10),n.lineTo(-6,-10),n.lineTo(4,6),n.lineTo(26,-14),n.stroke(),n.restore(),n.fillStyle=e.number,n.font=`54px 'Anton'`,n.textAlign=`center`,n.textBaseline=`middle`}n.restore()}let r=new k(t);return r.colorSpace=ue,r.flipY=!1,r.anisotropy=8,r}function gm(e,t){let n=document.createElement(`canvas`);n.width=1024,n.height=512;let r=n.getContext(`2d`);r.fillStyle=`#000`,r.fillRect(0,0,1024,512),r.textAlign=`center`,r.textBaseline=`middle`,r.lineJoin=`round`;let i=(e,t,n,i,a,o)=>{r.font=`${i}px 'Anton'`,r.save(),r.translate(t,n);let s=r.measureText(e).width;s>o&&r.scale(o/s,1),r.lineWidth=a,r.strokeStyle=`#0f0`,r.strokeText(e,0,0),r.fillStyle=`#ff0`,r.fillText(e,0,0),r.restore()};i(t,256,62,84,8,440),e&&(i(String(e),256,312,350,20,440),i(String(e),768,270,400,22,440));let a=new k(n);return a.colorSpace=``,a.flipY=!1,a.anisotropy=8,a}var Y={SIDE:.42,HIGH:.3,EASY:.66,TIRED:[.25,.7],NEAR:.05,FAR:.12,FOLLOW:16,WAIT:.05,REST:.12,TOP:1.4,JUMP:62,CUT:.7},_m=new T,eh=new tt,th=class{x=0;y=0;toX=0;toY=0;aimX=0;aimY=0;vx=0;vy=0;lag=0;rest=1;strain=0;drift=0;jx=0;jy=0;was=new tt;known=!1;r;constructor(e){this.r=e}step(e,t,n,r,i,a=!1){let{r:o}=this,s=!!i&&this.carry(i);(this.drift-=e)<0&&(this.drift=o.range(.35,1.3),this.jx=o.range(-r,r),this.jy=o.range(-r,r)*.7);let c=_n(t/Y.SIDE,n/Y.HIGH);this.strain=en(this.strain+(c>1&&!a?e:-2*e),0,Y.TIRED[1]);let l=ar(1,Y.EASY,R(Y.TIRED[0],Y.TIRED[1],this.strain)*R(.85,1.3,c)),u=c>l?l/c:1;t=en((t+this.jx)*u,-Y.SIDE,Y.SIDE),n=en((n+this.jy)*u,-Y.HIGH,Y.HIGH);let d=t-this.aimX,f=n-this.aimY,p=!s&&_n(d,f)<Y.FAR,m=(t,n)=>p?ut(t,en(n/e,-Y.TOP,Y.TOP),Y.FOLLOW,e):0;if(this.vx=m(this.vx,d),this.vy=m(this.vy,f),this.aimX=t,this.aimY=n,s)return this.x=this.toX=t,this.y=this.toY=n,this.lag=0,0;let h=_n(t-this.toX,n-this.toY),g=0;if(this.rest+=e,this.lag=h<Y.NEAR?0:this.lag+e,c>1||h>=Y.NEAR&&this.rest>Y.REST&&(h>Y.FAR||this.lag>Y.WAIT))this.toX=t,this.toY=n,this.lag=this.rest=0,g=h;else if(h<Y.FAR){let r=1-Math.exp(-e*Y.FOLLOW);this.toX+=this.vx*e+(t-this.toX)*r,this.toY+=this.vy*e+(n-this.toY)*r}let _=1-Math.exp(-e*Y.JUMP);return this.x+=(this.toX-this.x)*_,this.y+=(this.toY-this.y)*_,g}carry(e){let t=eh.copy(e).invert().multiply(this.was),n=!this.known||2*Math.acos(Math.min(1,Math.abs(t.w)))>Y.CUT;if(this.was.copy(e),this.known=!0,n)return!0;let r=(e,n)=>{_m.set(e,n,1).applyQuaternion(t),_m.multiplyScalar(1/Math.max(_m.z,.2));let r=Math.max(1,_n(_m.x/Y.SIDE,_m.y/Y.HIGH));return _m.multiplyScalar(1/r)};return r(this.toX,this.toY),this.toX=_m.x,this.toY=_m.y,r(this.x,this.y),this.x=_m.x,this.y=_m.y,r(this.aimX,this.aimY),this.aimX=_m.x,this.aimY=_m.y,!1}},nh={jaw:[0,1],corner:[-1,1],wide:[-1,1],upper:[0,1],inner:[-1,1],outer:[-1,1],knit:[0,1],lower:[-1,1],lid:[-.2,.62],low:[-.1,.28],gx:[-.42,.42],gy:[-.3,.3],blood:[0,1],lop:[-.7,.7],cross:[0,.05],cheek:[0,1],nod:[-1,1],tilt:[-1,1]},rh=Object.keys(nh),X=Object.fromEntries(rh.map((e,t)=>[e,t])),ih=rh.length,ah=rh.map(e=>nh[e][0]),oh=rh.map(e=>nh[e][1]),sh=e=>Float32Array.from(rh,t=>e[t]??0),ch=ih/3;function lh(e,t){for(let n=0;n<ch;n++){let r=0;for(let t=n*3+2;t>=n*3;t--)r=r*256+Math.round(ft((e[t]-ah[t])/(oh[t]-ah[t]))*255);t[n]=r}}function uh(e,t,n){for(let r=0;r<ch;r++){let i=e[t+r];for(let e=r*3;e<r*3+3;e++)n[e]=ar(ah[e],oh[e],i%256/255),i=Math.floor(i/256)}}var Z=(e,t={})=>({v:sh(e),talk:0,away:!1,from:0,to:1/0,...t}),dh={away:!0},fh={calm:[Z({corner:.28,wide:.06,low:.02}),Z({corner:.22,wide:.1,lower:-.22,inner:-.18,knit:.12,low:.04}),Z({jaw:.05,corner:.26,wide:.05,upper:.06,inner:.06,low:.01}),Z({corner:.38,inner:.1,outer:.12,cheek:.08,lop:.2})],run:[Z({jaw:.08,corner:.24,wide:.12,upper:.12,inner:-.22,knit:.18,low:.05,cheek:.1}),Z({jaw:.09,corner:.26,wide:-.12,upper:.05,inner:-.14,knit:.14,low:.03})],strain:[Z({jaw:.08,corner:.02,wide:.68,upper:.42,inner:-.7,outer:-.25,knit:.75,lower:.48,lid:.09,low:.15,cheek:.6,blood:.35}),Z({corner:.04,wide:.24,inner:-.6,outer:-.1,knit:.6,lower:-.62,lid:.06,low:.12,cheek:.4,blood:.3}),Z({jaw:.24,wide:.22,upper:.32,inner:-.45,outer:.1,knit:.45,lower:.3,low:.09,cheek:.3,blood:.3})],strike:[Z({jaw:.05,corner:-.12,wide:.78,upper:.55,inner:-.95,outer:-.2,knit:.95,lower:.55,lid:.12,low:.18,cheek:.65,blood:.4,nod:.25}),Z({corner:-.28,wide:.12,inner:-.92,outer:.1,knit:.9,lower:-.95,lid:.1,low:.16,cheek:.45,blood:.35,nod:.3}),Z({jaw:.16,corner:-.1,wide:-.55,inner:-.95,outer:.15,knit:.9,lower:.15,lid:.12,low:.16,cheek:.35,blood:.35,nod:.2})],pain:[Z({jaw:.14,corner:-.28,wide:.82,upper:.75,inner:-.45,outer:-.45,knit:1,lower:.6,lid:.52,low:.22,cheek:1,blood:.45,nod:.25,tilt:.35},{to:1.8}),Z({jaw:.46,corner:-.35,wide:.35,upper:.5,inner:.6,outer:-.45,knit:.85,lower:.35,lid:.5,low:.18,cheek:.8,blood:.55,nod:-.55,tilt:-.25},{talk:.2,to:2.6}),Z({jaw:.03,corner:-.2,wide:.7,upper:.62,inner:.35,outer:-.3,knit:.9,lower:.65,lid:.24,low:.2,cheek:.75,blood:.4,nod:.3},{...dh,from:1.2})],joy:[Z({jaw:.44,corner:.72,wide:.62,upper:.55,inner:-.42,outer:.18,knit:.3,lower:.42,lid:.04,low:.17,cheek:.95,blood:.5,nod:-.22},{talk:.2}),Z({jaw:.31,corner:1,wide:.5,upper:.4,inner:.16,outer:.3,lower:.12,lid:.13,low:.21,cheek:1,blood:.35,nod:-.15,tilt:.25},{talk:.3}),Z({jaw:.13,corner:.92,wide:.72,upper:.5,outer:.22,lower:.26,lid:.05,low:.15,cheek:.9,blood:.25,lop:.12,tilt:-.2}),Z({jaw:.28,corner:.76,wide:.2,upper:.34,inner:.7,outer:.9,lower:.12,lid:-.09,low:.08,cheek:.55,blood:.3,nod:-.05},{to:1.8}),Z({jaw:.38,corner:.85,wide:.42,upper:.46,inner:.34,outer:.05,knit:.12,lower:.22,lid:.47,low:.22,cheek:1,blood:.55,nod:-.75},{talk:.15}),Z({corner:.88,wide:.42,upper:.1,inner:-.22,outer:.26,lower:-.12,lid:.1,low:.15,cheek:.8,blood:.2,lop:.36,nod:.1,tilt:.3},{from:1.4})],sad:[Z({jaw:.17,corner:-.34,wide:.1,upper:.12,inner:1,outer:.34,knit:.42,lower:.12,lid:-.09,nod:-.05},{to:1}),Z({jaw:.03,corner:-.52,wide:.48,upper:.34,inner:.72,outer:-.4,knit:.85,lower:.1,lid:.44,low:.16,cheek:.42,gy:-.1,nod:.4},{...dh,to:1.3}),Z({jaw:.03,corner:-.72,wide:-.08,inner:.9,outer:-.38,knit:.5,lower:-.2,lid:.12,low:.04,gy:-.16,nod:.45,tilt:.25},{...dh,from:.8}),Z({corner:-.78,wide:.15,inner:.78,outer:-.42,knit:.72,lower:-.9,lid:.23,low:.1,cheek:.12,gy:-.2,nod:.65},{...dh,from:.8}),Z({jaw:.13,corner:-.32,inner:.95,outer:.05,knit:.3,lid:-.02,gy:.12,nod:-.5,tilt:-.2},{...dh,from:1,to:4}),Z({jaw:.07,corner:-.24,wide:-.46,inner:.6,outer:-.2,knit:.35,lid:.26,low:.05,gy:-.12,nod:.3},{...dh,from:1.8})],shout:[Z({jaw:.34,corner:-.1,wide:.12,upper:.32,inner:-.45,outer:.2,knit:.45,lower:.42,low:.06,cheek:.2,blood:.35,nod:-.1},{talk:.75}),Z({jaw:.3,wide:-.15,upper:.22,inner:.35,outer:.6,lower:.3,lid:-.05,blood:.3,nod:-.2},{talk:.7})],shock:[Z({jaw:.32,corner:-.1,wide:-.25,upper:.1,inner:1,outer:1,knit:.1,lower:.15,lid:-.17,low:-.05,nod:-.25},{to:1.2}),Z({jaw:.1,corner:-.4,wide:.42,upper:.3,inner:.95,outer:.45,knit:.55,lower:.4,lid:-.12,cheek:.2,nod:-.1,tilt:.3},{from:.4}),Z({jaw:.2,corner:.02,wide:-.12,inner:.7,outer:.72,knit:.38,lower:-.1,lid:-.05,low:.04,nod:.12,tilt:-.2},{from:1.2})],angry:[Z({jaw:.14,corner:-.35,wide:.35,upper:.52,inner:-1,outer:-.1,knit:1,lower:.42,lid:.05,low:.12,cheek:.3,blood:.55,nod:.2},{talk:.6,to:3.5}),Z({corner:-.38,wide:.12,inner:-.95,outer:.05,knit:.9,lower:-.8,lid:.07,low:.14,cheek:.2,blood:.5,nod:.35},{from:1.5}),Z({jaw:.24,corner:-.2,wide:.1,upper:.4,inner:-.6,outer:.65,knit:.6,lower:.35,lid:-.05,blood:.45,tilt:.35},{talk:.7,to:2.2})],stare:[Z({corner:.08,wide:.08,inner:-.66,outer:-.12,knit:.55,lower:-.42,lid:.06,low:.08,nod:.25}),Z({corner:.32,inner:-.42,outer:.12,knit:.3,lower:-.15,lid:.1,low:.11,cheek:.18,lop:.62,nod:.12,tilt:.3}),Z({jaw:.06,corner:.2,wide:-.18,upper:.08,inner:-.45,outer:-.15,knit:.4,lower:.16,lid:.05,low:.06,nod:.18})]},ph=sh({jaw:20,corner:13,wide:15,upper:15,inner:17,outer:16,knit:15,lower:15,lid:24,low:18,blood:2,lop:6,cross:18,cheek:12,nod:7,tilt:5}),mh=new Set([`shock`,`pain`,`strike`,`joy`]),hh=.59,gh=.0318,_h=new Set([`calm`,`run`,`strain`]),eg=.45,tg=.5,ng=e=>e<0||e>.27?0:e<.07?R(0,.07,e):1-R(.095,.27,e),Q=new Float32Array(ih),rg=class{v=new Float32Array(ch);ch=new Float32Array(ih);goal=new Float32Array(ih);raw=new Float32Array(ih);r;t;skip=!1;mood=`calm`;i=0;left=0;force=1;wind=.2;wait;blink=1;twice=!1;eyes;since=9;me;constructor(e=Math.random()){let t=this.r=new et(1+e*4e9);this.t=t.range(0,40),this.wait=t.range(.4,4),this.eyes=new th(t),this.me={show:t.range(.84,1.12),lop:t.range(-.28,.28),heavy:t.range(-.03,.06),first:t.int(0,11),pace:t.range(.85,1.2)},lh(this.ch,this.v)}update(e,t,n,r,i,a,o=9,s=!1){let c=n===tg;if(c)this.skip=!0;else if(this.skip){this.skip=!1;return}if(e<=0)return;_h.has(t)&&_h.has(this.mood)&&this.since<eg&&(t=this.mood);let{r:l,me:u,ch:d,goal:f,raw:p}=this,m=fh[t],h=this.t+=e,g=t===`calm`||t===`run`,_=mh.has(t),v=t!==this.mood;this.since=v?0:this.since+e*u.pace,(v||(this.left-=e)<0||this.since>=m[this.i%m.length].to)&&(this.i=this.next(m,v?u.first+l.int(0,1):this.i+1),this.mood=t,this.left=g?l.range(2.5,6):l.range(1.1,2.6),this.force=u.show*l.range(.9,1.08),v&&_&&(this.wait=Math.max(this.wait,.7))),c||(this.wind+=(n-this.wind)*(1-Math.exp(-e*.35)));let y=m[this.i%m.length],b=y.talk,x=this.force*(g||t===`stare`?1:ar(1.05,.88,R(.6,3.5,this.since)));for(let e=0;e<ih;e++)Q[e]=y.v[e]*x;let S=b&&R(-.35,.25,Math.sin(h*1.7+u.first)+.6*Math.sin(h*2.9)),C=S*(.5+.5*Math.sin(h*13.5+1.6*Math.sin(h*3.1))),w=b*(1-C);Q[X.jaw]*=1-.72*w,Q[X.upper]*=1-.35*w,Q[X.lower]*=1-.4*w,Q[X.wide]+=b*.42*S*Math.sin(h*4.7+1),Q[X.inner]+=b*.16*C,Q[X.outer]+=b*.18*C,Q[X.nod]+=b*.3*(C-.4);let T=.5+.5*Math.sin(h*ar(2.2,6.2,this.wind)),E=g?R(.25,.95,this.wind):0;Q[X.jaw]+=E*(.05+.11*T),Q[X.upper]+=E*.1*T,Q[X.lower]+=E*.1,Q[X.wide]-=E*.08*(1-T),Q[X.nod]+=E*.1*(T-.5),Q[X.blood]=Math.max(Q[X.blood],.55*R(.45,1,this.wind)),Q[X.corner]+=.05*Math.sin(h*.61),Q[X.inner]+=.07*Math.sin(h*.47+2),Q[X.outer]+=.06*Math.sin(h*.39),Q[X.lop]=y.v[X.lop]*(u.lop<0?-1:1)+u.lop+.08*Math.sin(h*.33),Q[X.tilt]=Q[X.tilt]*(u.first%2?1:-1)+.1*Math.sin(h*.52+u.first),Q[X.cross]=c?.029:en(gh/o,.005,.029),this.look(e,y,c,r,i,a,s);let D=this.eyes.toY;Q[X.lid]+=u.heavy-.72*D,Q[X.low]+=.25*D;for(let t=0;t<ih;t++){if(t===X.gx||t===X.gy)continue;let n=en(Q[t],ah[t],oh[t]),r=1-Math.exp(-e*ph[t]*(Math.abs(n)>Math.abs(p[t])?_?1.5:1:t===X.jaw||t===X.lid?1:.55));f[t]+=(n-f[t])*r,p[t]+=(f[t]-p[t])*r}this.blink+=e,this.blink>.28&&(this.wait-=e)<0&&(this.blink=0,this.twice=!this.twice&&l.chance(.14),this.wait=this.twice?.03:l.range(1.6,5.2)*(t===`stare`||t===`shock`||t===`strike`?1.7:t===`sad`?.7:1));let O=ng(this.blink);d.set(p),d[X.lid]=ar(p[X.lid],hh,O),d[X.low]=ar(p[X.low],.1,O),lh(d,this.v)}next(e,t){for(let n=t;n<t+e.length;n++){let t=e[n%e.length];if(this.since>=t.from&&this.since<t.to)return n}return t}look(e,t,n,r,i,a,o=!1){let{raw:s,eyes:c}=this,l=t.v[X.gy];n||(t.away?(r=en(r,-.5,.5)*.3+.12*Math.sin(this.t*.4),i=l+en(i,-.3,.3)*.25):i+=l*.4),c.step(e,r,i,n?.006:.016,a,o)>.3&&this.wait>.25&&this.r.chance(.55)&&(this.wait=0),s[X.gx]=c.x,s[X.gy]=c.y}},ig=[`day`,`evening`,`night`],ag=e=>ig.find(t=>t===new URLSearchParams(e).get(`time`))??`night`,og={X:46,Z:27,R:22.6,Y:34},sg={R:17,Y:22.9,HOUSE:22.6,TOP:16.6},cg=.45,lg=[[[-54,42,-46],1.75,`#eaf2ff`],[[54,42,-46],1.75,`#f2f5ff`],[[-46,44,50],1.28,`#fff3e4`],[[46,44,50],1.28,`#fff6ea`]],ug=(e,...t)=>lg.map(([n,r,i],a)=>[n,r*e,i,t[a]??0,2.2]),dg={far:ug(1,.82,.82,.82,.82),sun:!1,dome:`#b9cdf5`,lawn:`#33502a`,fill:.55,env:.75,amb:[0,0,0],flood:1,lamp:1,beam:1,led:1,bands:0,back:0,air:[1,1,1],haze:[0,0,0],mist:0,zenith:[.006,.011,.035],horizon:[.075,.06,.095],rise:.42,glow:[0,0,0],cloud:[.06,.052,.08],shade:[.06,.052,.08],cover:[.45,.85,0,1],bloom:[1,.85]},fg={far:[[[-.335,.743,.579],4.1,`#fff6e4`,.94,1.5],...ug(.12).slice(1)],sun:!0,dome:`#f0f1ee`,lawn:`#7f9a4e`,fill:1,env:.6,amb:[.42,.48,.58],flood:.1,lamp:.1,beam:0,led:.62,bands:1,back:.15,air:[1.28,1.26,1.2],haze:[.6,.74,.92],mist:9e-4,zenith:[.105,.265,.64],horizon:[.5,.68,.9],rise:.55,glow:[.7,.62,.46],cloud:[1.22,1.2,1.16],shade:[.6,.69,.83],cover:[.5,.7,1,0],bloom:[1.9,.5]},pg={far:[[[-.731,.454,-.508],6,`#ffc58c`,.9,2],...ug(.7,0,.85).slice(1).map(([e,t,...n],r)=>[e,t*(r?.8:1.6),...n])],sun:!0,dome:`#b4b9f2`,lawn:`#5f5a34`,fill:1.1,env:.75,amb:[.25,.2,.25],flood:.6,lamp:.7,beam:.45,led:.9,bands:.4,back:.95,air:[1.14,.94,.8],haze:[.62,.36,.27],mist:.0016,zenith:[.095,.115,.34],horizon:[.98,.44,.27],rise:.95,glow:[1.3,.55,.2],cloud:[1.3,.54,.38],shade:[.33,.19,.33],cover:[.44,.76,.95,.12],bloom:[1.3,.75]},mg={...fg,far:[[[-.15,.97,.2],1.75,`#e9eef4`,.5,4.5],...ug(.24).slice(1)],sun:!1,dome:`#dde3ea`,lawn:`#4d5f3a`,fill:1.4,env:.95,amb:[.44,.48,.54],flood:.35,lamp:.45,beam:.22,led:.78,bands:.45,back:0,air:[1.05,1.08,1.12],haze:[.5,.55,.6],mist:.0036,zenith:[.42,.47,.54],horizon:[.62,.67,.72],rise:.6,glow:[0,0,0],cloud:[.74,.77,.81],shade:[.4,.44,.5],cover:[.05,.42,1,0],bloom:[1.5,.6]},hg={...pg,far:ug(.88,.7,.7,.7,.7),sun:!1,dome:`#a8a6c8`,lawn:`#3a4c30`,fill:.75,amb:[.12,.115,.16],flood:.88,lamp:.95,beam:.9,led:.95,bands:.2,back:0,air:[1,.98,1.04],haze:[.2,.17,.23],mist:.0034,zenith:[.12,.12,.2],horizon:[.4,.27,.32],rise:.8,glow:[0,0,0],cloud:[.31,.24,.31],shade:[.13,.12,.19],cover:[.05,.42,1,0],bloom:[1.1,.85]},gg=(e,t,n)=>({...e,far:e.far.map(([e,t,...r])=>[e,t*n,...r]),fill:e.fill*n,env:e.env*n,lawn:`#aab6c6`,amb:e.amb.map(e=>e*1.12),haze:e.haze.map(e=>e*t),mist:e.mist*1.35}),_g={day:[fg,mg,gg(mg,1.22,.76)],evening:[pg,hg,gg(hg,1.2,.95)],night:[dg,{...dg,far:ug(1.03,.82,.82,.82,.82),dome:`#bccdf2`,fill:.66,env:.88,cover:[.3,.7,0,0]},{...dg,cover:[.3,.7,0,0]}]},e_=()=>({value:new G(0,0,0)}),t_=(e=1)=>({value:e}),n_={uShade:{value:new Float32Array(6)},uNap:{value:new w},uSun:e_(),uAmb:e_(),uHaze:e_(),uMist:t_(0),uFlood:t_(),uLamp:t_(),uBeam:t_(),uLed:t_(),uAir:{value:new G(1,1,1)}},r_={uCast:{value:lg.map(()=>new O(0,0,0,0))}},i_={uZenith:e_(),uHorizon:e_(),uRise:t_(.42),uGlow:e_(),uCloud:e_(),uBase:e_(),uCover:{value:new O(.45,.85,0,1)},uDisc:t_(0)},a_=e=>e.toFixed(2),o_=`vec2(${a_(og.X)}, ${a_(og.Z)})`,s_=`
uniform vec3 uShade[2];
float roofed(vec2 q){ return max(min(q.y - ${a_(sg.R)}, (.41421 * q.y - q.x) * .92388), min(q.x - ${a_(sg.R)}, (.41421 * q.x - q.y) * .92388)); }
float sunlight(vec3 p){
  if (uShade[1].z > .5) {
    vec2 s = uShade[0].xz / max(uShade[0].y, .05), a = abs(p.xz + s * max(${a_(sg.Y)} - p.y, 0.)) - ${o_}, b = abs(p.xz + s * max(${a_(sg.TOP)} - p.y, 0.)) - ${o_};
    return 1. - uShade[1].x * smoothstep(-1., 1., max(roofed(a), p.y < ${a_(sg.TOP)} ? (b.x + b.y) * .70711 - ${a_(sg.HOUSE)} : -9.) / max(uShade[1].y, .01));
  }
  vec2 q = abs(p.xz + uShade[0].xz * max(${og.Y.toFixed(1)} - p.y, 0.) / max(uShade[0].y, .05)) - vec2(${og.X.toFixed(1)}, ${og.Z.toFixed(1)});
  return 1. - uShade[1].x * smoothstep(-1., 1., (length(max(q, 0.)) + min(max(q.x, q.y), 0.) - ${og.R.toFixed(1)}) / max(uShade[1].y, .01));
}`,c_=`${s_}
uniform vec3 uSun, uAmb, uHaze; uniform float uMist, uFlood;
float sees(vec3 p){ float d = max(abs(p.x) - 60., abs(p.z) - 41.);
  if (uShade[1].z > .5) { vec2 q = abs(p.xz) - ${o_}; float k = p.y < 5.5 ? mix(1., .70, smoothstep(2., 9., d)) : mix(.72, .42, smoothstep(6., 17., p.y)); return mix(max(k, .85), k, smoothstep(-2., 2., max(.41421 * q.y - q.x, .41421 * q.x - q.y))); }
  return p.y < 12. ? mix(1., .32, smoothstep(5.5, 18.5, d)) : mix(.78, .40, smoothstep(15., 29., p.y)); }
vec3 daylight(vec3 p, vec3 n){ return uAmb * sees(p) * (.66 + .34 * n.y) + uSun * max(dot(n, uShade[0]), 0.) * sunlight(p); }
float mist(vec3 p){ return 1. - exp(-uMist * distance(cameraPosition, p)); }`;{let e=K,t=`getDirectionalLightInfo( directionalLight, directLight );`;e.lights_pars_begin+=s_,e.lights_fragment_begin=e.lights_fragment_begin.replace(t,`${t}
		#if UNROLLED_LOOP_INDEX == 0
		directLight.color *= sunlight( ( vec4( geometryPosition, 0. ) * viewMatrix ).xyz + cameraPosition );
		#endif`);for(let e of[`standard`,`physical`])ur[e].uniforms.uShade=n_.uShade}var l_=class{lights=[];look=dg;dome=new D(dg.dome,dg.lawn,dg.fill);now=``;dark=[];constructor(e,t){let n={low:1,medium:2,high:4}[t],r=t===`high`?2048:1536;for(let t=0;t<lg.length;t++){let i=new tn,a=i.shadow;i.userData.dir=new T(0,1,0),i.castShadow=t<n,a.mapSize.set(r,r),a.normalBias=.012,a.bias=-3e-4,Object.assign(a.camera,{left:-26,right:26,top:20,bottom:-20,near:10,far:130}),e.add(i,i.target),this.lights.push(i)}e.add(this.dome),this.set(`night`,0)}set(e,t){let n=e+t;if(n===this.now)return!1;this.now=n;let r=this.look=_g[e][t],i=n_,a=i_,o=i.uNap.value.set(0,0),s=0;r.far.forEach(([e,t,n,r,i],a)=>{let c=this.lights[a],l=c.shadow,u=c.userData.dir.fromArray(e).normalize();c.color.set(n),c.intensity=t,this.place(c),l.intensity=r,l.radius=i,o.x+=u.x*t,o.y+=u.z*t,s+=t,l.autoUpdate=r>0,l.needsUpdate=!0}),o.divideScalar(s);let c=r.far.map(([e])=>e[1]/Math.hypot(...e)),l=r.far.reduce((e,[,t],n)=>e+t*c[n],.6*r.fill+.5*r.env);r.far.forEach(([e,t,,n,r],i)=>{r_.uCast.value[i].set(-e[0]/e[1],-e[2]/e[1],r*.006/c[i],0),this.dark[i]=n*t*c[i]/l}),this.threads(),this.dome.color.set(r.dome),this.dome.groundColor.set(r.lawn),this.dome.intensity=r.fill;let u=this.lights[0];return u.userData.dir.toArray(i.uShade.value),r.sun||i.uShade.value.fill(0,0,3),i.uShade.value.set([+!!r.sun,cg],3),i.uSun.value.copy(u.color).multiplyScalar(r.sun?u.intensity/Math.PI:0),i.uAmb.value.fromArray(r.amb),i.uHaze.value.fromArray(r.haze),i.uMist.value=r.mist,i.uFlood.value=r.flood,i.uLamp.value=r.lamp,i.uBeam.value=r.beam,i.uLed.value=r.led,i.uAir.value.fromArray(r.air),a.uZenith.value.fromArray(r.zenith),a.uHorizon.value.fromArray(r.horizon),a.uRise.value=r.rise,a.uGlow.value.fromArray(r.glow),a.uCloud.value.fromArray(r.cloud),a.uBase.value.fromArray(r.shade),a.uCover.value.fromArray(r.cover),a.uDisc.value=+!!r.sun,!0}place(e){e.position.copy(e.target.position).addScaledVector(e.userData.dir,70)}threads(){this.lights.forEach((e,t)=>{r_.uCast.value[t].w=e.castShadow?this.dark[t]:0})}focus(e,t,n){this.threads();for(let r of this.lights){if(!r.castShadow||!r.shadow.autoUpdate)continue;let i=r.shadow.camera,a=t*2/r.shadow.mapSize.x,o=e=>Math.round(e/(a*8))*a*8;Math.abs(i.right-t)>t*.04&&(i.left=-t,i.right=t,i.top=n,i.bottom=-n,i.updateProjectionMatrix()),r.target.position.set(o(e.x),0,o(e.z)),this.place(r)}}},u_={vertex:`varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,fragment:`varying vec3 vD; uniform float uTime, uRise, uDisc; uniform vec3 uShade[2], uSun, uZenith, uHorizon, uGlow, uCloud, uBase; uniform vec4 uCover;
    float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    float puffs(vec2 q){ return n(q * 1.7 + uTime * .006) * .55 + n(q * 3.9 + 3. + uTime * .01) * .3 + n(q * 8.) * .15; }
    void main(){ vec3 d = normalize(vD); float y = max(d.y, 0.), m = max(dot(d, uShade[0]), 0.);
      vec3 c = mix(uHorizon, uZenith, pow(y, uRise)) + uGlow * (.34 * m * m * m + .8 * pow(m, 48.));
      vec2 q = d.xz / (y + .16); float cl = puffs(q), a = smoothstep(uCover.x, uCover.y, cl + ((n(q * 17.) - .5) * .10 + (n(q * 37.) - .5) * .05) * uCover.z) * smoothstep(.02, .3, y) * (1. - .92 * smoothstep(.955, .99, m));      // as long as it shines no cloud stands before the sun
      vec3 body = mix(uBase, uCloud, clamp(.72 + 3. * (cl - puffs(q + uShade[0].xz * .4)) - 1.6 * (cl - .5), 0., 1.)) + uGlow * .30 * m * m;      // thinner towards the sun: that side is lit. Dark where it is thick
      c = c * (1. - uCover.z * a) + body * a;
      vec2 sp = d.xz / (y + .3) * 90.; float st = step(.9965, h(floor(sp))) * smoothstep(.45, .1, length(fract(sp) - .5)); c += vec3(.8, .88, 1.) * st * smoothstep(.62, .35, cl) * .7 * uCover.w;
      c += uDisc * uSun * (14. * smoothstep(.99990, .99996, m) + .6 * pow(m, 900.)) * (1. - .85 * a);
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`},d_=`
uniform vec4 uMouth, uBrows, uLids, uMood;        // jaw, corners, width, upper lip | inner brow, outer brow, frown, lower lip | upper and lower lid (radians), gaze | blood, lopsided, cross-eyed, cheeks
uniform vec4 uBuild[5];                           // jaw, chin, nose, cheeks | width of the chin, brow ridge, lips, length | tilt of the eyes, distance of the brows, width of nose and mouth | cheekbones, bridge of the nose, ears, corners of the mouth | tip and hump of the nose, bow of the lips, fold below them
const vec3 HO = vec3(0., 1.705, .004), EYE = vec3(.0318, 0., .0672);
float sq(float a) { return a * a; }
/** 0: eyes open, 1: closed */
float shut() { return smoothstep(.10, .45, uLids.x); }
/** a soft ball of influence, on both halves of the face */
float ball(vec3 q, vec3 c, vec3 r) { vec3 d = (vec3(abs(q.x), q.yz) - c) / r; return exp(-dot(d, d)); }
/** turns v like the eye that looks along (gaze, 1) instead of straight ahead */
vec3 look(vec3 v, float side) { vec3 g = normalize(vec3(uLids.z - side * uMood.z, uLids.w, 1.)), a = vec3(-g.y, g.x, 0.); return v * g.z + cross(a, v) + a * dot(a, v) / (1. + g.z); }
`,f_=`
vec3 gWarp;
/** a turn about the jaw joint, w: how much of this point hangs on the lower jaw. The lips are sculpted 4 mm apart, so a closed mouth is a small turn upwards */
vec3 jaw(vec3 q, float w) {
  float a = w * smoothstep(-.014, .022, q.z) * smoothstep(-.158, -.120, q.y + .25 * (.075 - q.z)) * (.0447 - uMouth.x * .42), c = cos(a), s = sin(a); vec2 d = q.yz - vec2(-.020, -.004); return vec3(0., d.x * c + d.y * s - d.x, d.y * c - d.x * s - d.y);
}
/** longer or shorter below the nose */
float stretch(vec3 q) { return (q.y + .040) * uBuild[1].w * .075 * smoothstep(-.036, -.058, q.y) * smoothstep(-.035, .020, q.z); }
`,p_=`
uniform vec3 uTone; float gSpec; vec3 gBump;                                      // strength of the highlight, slope of the small relief in the space of the resting head
/**
 * the almond between the open lids as the finished model has it: height of the upper and of the lower rim, u: outwards from the middle of the eye, 1 is 14.6 mm. It is sculpted by opening() in
 * art/body.py, but the upper rim comes out of the mesh a little higher than that, most of all towards the nose: here it lies up to .3 mm over the sculpt, and the lower one .13 mm under it. tools/headform.ts measures all of them
 */
vec2 opening(float u) { float v = u / .88, a = pow(max(1. - v * v, 0.), .55); return a * vec2(.0042 * (1. - .18 * v), -.00463 * (1. + .14 * v)) + .0013 * u; }
`,m_=`
uniform mat4 projectionMatrix; uniform float uFlood;
float gEdge;                                      // 0..1: how much of those masts he gets here. Skin, eyes and hair ask for it after fill()
vec3 fill(vec3 n, vec3 V) {
  float tall = 2. * vViewPosition.z / projectionMatrix[1][1];      // how many metres the picture is high where he stands: 0.6 around a face, more than 4.6 in play. No matter how many pixels it has
  float low = smoothstep(.70, .88, uFlood) * (1. - smoothstep(2.2, 2.3, cameraPosition.y)), near = 1. - smoothstep(mix(2.2, 3.6, low), 4.6, tall);      // the lens behind a free kick stands at 2.35
  vec3 back = vec3(0.), edge = vec3(0.), b = vec3(0.); float roof = sunlight((vec4(-vViewPosition, 0.) * viewMatrix).xyz + cameraPosition); gEdge = low * near * smoothstep(1.8, 2.6, tall);
  #if NUM_DIR_LIGHTS > 0
  #pragma unroll_loop_start
  for (int i = 0; i < NUM_DIR_LIGHTS; i++) { b = directionalLights[i].color * max(-dot(V, directionalLights[i].direction), 0.) * (UNROLLED_LOOP_INDEX == 0 ? roof : 1.); back += b; edge += b * max(.8 * dot(n, directionalLights[i].direction) + .2, 0.); }
  #pragma unroll_loop_end
  #endif
  return near * (vec3(1.02, .98, .92) * (.165 * max((dot(n, normalize(vec3(-.42, .46, .78))) + .30) / 1.30, 0.) + .05 * max(dot(n, V), 0.)) + vec3(.135, .125, .112) * mix(back, vec3(dot(back, vec3(.33))), .4) * max((dot(n, normalize(vec3(.50, -.04, .86))) + .12) / 1.12, 0.)) + .12 * gEdge * edge;
}
`,h_=m_+`
void RE_Direct_Flesh(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); if (gSkin < .01) return;
  float d = dot(geometryNormal, directLight.direction); const vec3 w = vec3(.48, .24, .15); reflectedLight.directDiffuse += gSkin * .9 * directLight.color * (max((d + w) / ((1. + w) * (1. + w)), 0.) - max(d, 0.)) * BRDF_Lambert(material.diffuseColor);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Flesh
`,g_=(e=``)=>`
{ vec3 V = normalize(vViewPosition), L = normalize(vec3(-.42, .46, .78)), soft = fill(normal, V); float sheen = pow(max(dot(normal, normalize(L + V)), 0.), 20.) + gEdge * fr;
  outgoingLight += gSkin * gAO * soft * (2. - smoothstep(.02, .26, uSkin.g)) * (diffuseColor.rgb + .08 * gSpec * sheen);${e} }`,__={VERT:d_+f_+`
/** how much of the skin hangs on the lower jaw */
float hangs(vec3 q) {
  float m = q.y + .0702 + .0228 * (q.z + .004), ax = abs(q.x), k = smoothstep(.019, .040, ax), up = max(uMouth.y, 0.), part = smoothstep(.03, .18, uMouth.x);          // m: height over the line between the lips
  float w = smoothstep(mix(.0009, .030, k), mix(-.0009, -.036, k), m + .022 * up * k * part * (1. - smoothstep(.036, .058, ax)));          // a smile hangs its corners on the cheeks, not on the jaw
  return w * (1. - (.52 + .30 * up) * part * smoothstep(.0075, .0265, ax) * (1. - smoothstep(.030, .050, ax)) * smoothstep(-.034, -.004, m));          // the lower lip is a bow between them, not a drawer
}

/** the bones he was born with; the first terms take back what the sculpt overdid for everybody */
vec3 build(vec3 q) {
  vec4 a = uBuild[0], b = uBuild[1], c = uBuild[2], d = uBuild[3], e = uBuild[4]; float ax = abs(q.x), sx = clamp(q.x / .006, -1., 1.); vec3 o = vec3(0., stretch(q), 0.);
  o += ball(q, vec3(.064, -.052, .042), vec3(.028, .027, .034)) * (.0064 + .0036 * a.w) * vec3(sx, 0., .25);                         // cheeks: no more hollows, unless he is a lean one
  o += ball(q, vec3(.062, -.014, .036), vec3(.017, .014, .028)) * (-.0026 + .0024 * d.x) * vec3(sx, 0., .35);                        // cheekbones
  o += (ball(q, vec3(.057, -.039, .054), vec3(.016, .017, .022)) - ball(q, vec3(.060, -.017, .072), vec3(.014, .012, .017))) * (.0044 - .0009 * d.x - .0012 * a.w) * vec3(sx * .5, 0., 1.);       // below them no ledge: what sticks out fills the hollow
  o.z += .0021 * ball(q, vec3(.0325, -.0645, .0725), vec3(.0062, .0085, .0130)) + .0022 * ball(q, vec3(.0275, -.0700, .0750), vec3(.0046, .0080, .0110)) - .0017 * ball(q, vec3(.0200, -.0700, .0850), vec3(.0050, .0078, .0100));       // lips run out into the cheek, there is no pit beside them
  o += ball(q, vec3(.056, -.074, .004), vec3(.022, .026, .032)) * (-.0012 + .0060 * a.x) * vec3(sx, 0., 0.);                         // angle of the jaw
  o += ball(q, vec3(.041, -.100, .040), vec3(.020, .020, .034)) * (-.0008 + .0042 * a.x) * vec3(sx, -.25, 0.);
  o += ball(q, vec3(0., -.112, .073), vec3(.026, .020, .030)) * vec3(0., .0016 - .0046 * a.y + .0016 * b.x, .0026 * a.y);            // chin: a broad one is flat below, a narrow one runs to a point
  o.z -= .0019 * e.w * ball(q, vec3(0., -.0925, .0800), vec3(.0170, .0080, .0160));                                                  // the fold between it and the lower lip
  o += ball(q, vec3(.018, -.111, .066), vec3(.013, .018, .028)) * .0046 * b.x * vec3(sx, 0., .15);
  o += ball(q, vec3(0., -.036, .103), vec3(.016, .019, .018)) * vec3(0., .0026 * e.x - .0030 * a.z, .0044 * a.z);                   // nose: length and where its tip looks, wings, bridge
  o.z += .0022 * e.y * ball(q, vec3(0., -.0190, .0970), vec3(.0085, .0095, .0150)); o.x -= sx * .0010 * e.y * ball(q, vec3(.0070, -.0375, .1000), vec3(.0065, .0080, .0120));       // a hump with a slim tip, or a hollow with a round one
  o += ball(q, vec3(.0130, -.0400, .0910), vec3(.0085, .0100, .0160)) * (.0002 + .0030 * c.z) * vec3(sx, 0., 0.);
  o += ball(q, vec3(.0070, -.0080, .0880), vec3(.0080, .0190, .0150)) * (.0004 + .0013 * c.z) * vec3(sx, 0., 0.) + ball(q, vec3(0., -.0090, .0930), vec3(.0110, .0130, .0170)) * .0027 * d.y * vec3(0., 0., 1.);
  o += ball(q, vec3(.026, .0185, .0800), vec3(.027, .0100, .0210)) * vec3(0., -.0018 * b.y, .0015 + .0026 * b.y);                    // the ridge that shades the eyes
  o += ball(q, vec3(.021, -.0135, .0800), vec3(.013, .0065, .0180)) * vec3(0., 0., -.0011) + ball(q, vec3(.0150, .0030, .0830), vec3(.0070, .0110, .0140)) * vec3(0., 0., -.0014 - .0006 * b.y);
  float lip = exp(-sq(q.x / .021)) * smoothstep(.066, .080, q.z), bow = e.z * (1. - smoothstep(.1, .6, uMouth.y)); o += lip * ((.10 + b.z + .35 * bow) * exp(-sq((q.y + .0645) / .0055)) * vec3(0., .0013, .0017) + (.10 + b.z - .35 * bow) * exp(-sq((q.y + .0805) / .0060)) * vec3(0., -.0013, .0020));
  o.y -= .0014 * bow * lip * exp(-sq(q.x / .0085) - sq((q.y + .0715) / .0090));                                                      // the line between them dips in the middle or arches: both lips go together, or the mouth would open. A smile pulls it straight
  o.x += q.x * c.w * .13 * exp(-sq((q.y + .0715) / .0150)) * smoothstep(.050, .070, q.z) * (1. - smoothstep(.030, .046, ax));
  o += ball(q, vec3(.0270, -.0712, .0765), vec3(.0105, .0095, .0200)) * vec3(0., -.0019 + .0018 * d.w, .0012);                                                                                         // nobody smirks without a reason
  o.x += sx * .0045 * d.z * smoothstep(.0745, .0900, ax) * smoothstep(-.052, -.030, q.y);
  return o;
}

/** what the muscles do to it */
vec3 mimic(vec3 q) {
  float ax = abs(q.x), sx = clamp(q.x / .006, -1., 1.), lean = 1. + uMood.y * clamp(q.x / .024, -1., 1.), open = uMouth.x, up = max(uMouth.y, 0.) * mix(1., lean, .6), down = max(-uMouth.y, 0.) * lean, wide = max(uMouth.z, 0.), kiss = max(-uMouth.z, 0.), lift = uMouth.w * lean, low = max(uBrows.w, 0.), press = max(-uBrows.w, 0.); vec3 o = vec3(0.);
  float line = q.y + .0702 + .0228 * (q.z + .004), front = smoothstep(.058, .076, q.z), mid = exp(-sq(q.x / .020) - sq((q.y + .0715) / .0115)) * front;
  o += ball(q, vec3(.0268, -.0715, .0760), vec3(.0140, .0130, .0230)) * (up * vec3(sx * .0046, .0078, -.0030) + down * vec3(sx * .0012, -.0070, -.0008) + wide * vec3(sx * .0064, .0004, -.0036) + kiss * vec3(sx * -.0080, 0., .0034));       // corners of the mouth
  o += mid * vec3(0., -clamp(line / .003, -1., 1.) * (.0013 * press - .0009 * kiss + .0008 * (1. - smoothstep(0., .06, open + lift + low))), .0048 * kiss - .0026 * press - .0016 * wide - .0013 * up);
  float thin = min(.5 * up + .6 * wide, 1.) * exp(-sq(q.x / .0240)) * front; o.y += thin * (-.30 * max(line - .0020, 0.) * (1. - smoothstep(.0085, .0170, line)) + .26 * max(-line - .0020, 0.) * (1. - smoothstep(.0100, .0180, -line)));       // stretched lips are thin lips
  o += exp(-sq(q.x / (.0215 + .0075 * min(up, 1.))) - sq((q.y + .0655) / .0095)) * (1. - .14 * up * exp(-sq(q.x / .0105))) * front * smoothstep(-.001, .002, line) * vec3(0., .0044 * lift + .0012 * open + .0012 * up, .0004 * lift);          // a smile is lifted over the canines, not under the nose
  o += exp(-sq(q.x / .0190) - sq((q.y + .0790) / .0085)) * front * smoothstep(.001, -.002, line) * vec3(0., -.0040 * low - .0010 * open, .0006 * low);
  o += ball(q, vec3(.0135, -.0405, .0900), vec3(.0100, .0110, .0180)) * vec3(sx * (.0014 * lift + .0007 * open), .0024 * lift, 0.);                                                                       // wings of the nose
  o += ball(q, vec3(.0410, -.0310, .0700), vec3(.0240, .0200, .0300)) * (up * vec3(sx * .0018, .0046, .0044) + uMood.w * vec3(0., .0026, .0018));                                                          // cheeks
  o.x -= sx * .0030 * open * (1. - .9 * min(up, 1.)) * ball(q, vec3(.0580, -.0640, .0480), vec3(.0220, .0260, .0300)); o += ball(q, vec3(0., -.0995, .0760), vec3(.0180, .0110, .0200)) * (press + down) * vec3(0., .0019, .0013);   // the chin bunches up
  float h = q.y - .0180, fall = exp(-sq(h / (h > 0. ? .0260 : .0110))) * smoothstep(.026, .050, q.z), inner = exp(-sq((ax - .0130) / .0140)) * fall, outer = exp(-sq((ax - .0400) / .0170)) * fall, bi = uBrows.x, bo = uBrows.y * (1. - .8 * uMood.y * sx);
  o.y += inner * bi * (bi > 0. ? .0062 : .0050) + outer * bo * (bo > 0. ? .0066 : .0040); o.z += .0018 * (inner * max(-bi, 0.) + .6 * outer * max(-bo, 0.)); o.x -= sx * .0036 * uBrows.z * inner;
  return o;
}

/** the lids are a shell around the eyeball: they slide over it and never cut into it. Towards the corners the opening is lower and they have less far to go */
float gDome;                                      // how much of this point is a closed lid: a smooth dome, whatever crease was there before
vec3 lids(vec3 q) {
  float s = q.x < 0. ? -1. : 1.; vec3 e = vec3(q.x * s, q.yz) - EYE, e0 = e; float near = (1. - smoothstep(.0086, .0162, abs(e.x))) * (1. - smoothstep(.0260, .0360, length(e.yz))) * smoothstep(-.001, .004, e.z); gDome = 0.; if (near <= 0.) return vec3(0.);
  float top = smoothstep(-.07, .09, atan(e.y, max(e.z, .0075)) - .09 * e.x / .0146 + .03), t = uBuild[2].x * .11 * near, c = cos(t), n = sin(t); e.xy = vec2(e.x * c - e.y * n, e.x * n + e.y * c);          // top: which lid it belongs to is settled before the eye tilts
  float h = atan(e.y, max(e.z, .0075)), a = near * mix(-uLids.y * (1. - smoothstep(.40, 1.10, -h)), uLids.x * (1. - smoothstep(.28, .80, h)), top);
  c = cos(a); n = sin(a); e.yz = vec2(e.y * c - e.z * n, e.z * c + e.y * n); gDome = near * top * shut(); e *= mix(1., .0154 / max(length(e), .001), gDome * .9 * (1. - smoothstep(.22, .62, h - a))); gDome *= 1. - smoothstep(.40, 1.15, h - a); e -= e0; return vec3(e.x * s, e.yz);
}
/** all of it together. Below 1.53 he is body, and 3 cm higher, still under the chin, the head has its full pull: a long face moves the throat by a centimetre, and headFrame() must not find a step there */
vec3 headWarp(vec3 p, float r) {
  if (p.y < 1.53 || r > .5) return vec3(0.); vec3 q = p - HO, o = jaw(q, hangs(q));
  o += build(q) + mimic(q) + lids(q); vec3 c = EYE * vec3(q.x < 0. ? -1. : 1., 1., 1.), e = q + o - c; float was = length(q - c), l = length(e);         // no brow sinks into an eye
  return (was < .030 && q.z > EYE.z ? o + e * (max(l, min(was, .0152)) / max(l, .001) - 1.) : o) * smoothstep(1.53, 1.56, p.y);
}
/**
 * the surface follows the pull, and so do its light and the baked relief: n and t come back turned. That takes the warp three times, here and a step along t and b, and
 * the D3D11 compiler would write all of its sums down three times. So a loop asks for it, and begins at r: that is 0 on every head, but only we know it, so it cannot be unrolled
 */
void headFrame(vec3 p, float r, inout vec3 n, inout vec3 t) {
  gDome = 0.; gWarp = vec3(0.); if (p.y < 1.53 || r > .5) return; n = normalize(n); if (!(dot(t, t) > .5)) t = cross(n, abs(n.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.)); t = normalize(t - n * dot(t, n));
  const float E = .0009; vec3 b = cross(n, t), u = vec3(0.), v = vec3(0.); float dome = 0.;
  for (int i = int(r); i < 3; i++) { vec3 d = i < 1 ? vec3(0.) : (i < 2 ? t : b) * E, w = headWarp(p + d, r); if (i < 1) { gWarp = w; dome = gDome; } else if (i < 2) u = d + w - gWarp; else v = d + w - gWarp; }
  vec3 out1 = p + gWarp - HO; out1.x = abs(out1.x); out1 = normalize(out1 - EYE); if (p.x < 0.) out1.x = -out1.x; n = normalize(mix(normalize(cross(u, v)), out1, dome * .85)); t = normalize(u - n * dot(u, n));
}
`,VERT_NORMAL:`
vRestT = tangent; headFrame(position, region.x, objectNormal, objectTangent);`,FRAG:d_+p_+`
uniform vec4 uBrowCut, uBeardCut, uMark; uniform vec3 uLip;                       // arch, slope, weight, slit | bare cheeks, bare lip, bare chin, length | freckles, mole x and y, how thin the brows end
uniform vec2 uRoots;                                                              // does a shell of hair cover his temples, height of its line on the forehead
float gSoft;                                                                     // how much of the baked relief to forget
/** folds that come and go with the face: height in metres */
float folds(vec3 f) {
  float ax = abs(f.x), z = smoothstep(.040, .060, f.z), up = max(uMouth.y, 0.), raise = max(max(uBrows.x, uBrows.y), 0.), h = 0.;
  float w = f.y + .0040 * cos(f.x * 62.); h -= .00030 * raise * exp(-sq((f.y - .043) / .014)) * exp(-sq(ax / .044)) * pow(.5 + .5 * cos(w * 740.), 4.);                                                        // forehead
  h -= .00055 * uBrows.z * exp(-sq((ax - .0052 - .10 * (f.y - .018)) / .0016) - sq((f.y - .0195) / .0085)) * z;                                                                                                // between the brows
  vec2 a = vec2(.0200, -.0440), b = vec2(.0335, -.0690) + vec2(.0050, .0030) * up, d = vec2(ax, f.y) - a; float t = clamp(dot(d, b - a) / dot(b - a, b - a), 0., 1.); h -= (.00008 + .00078 * max(up, uMouth.w)) * exp(-sq(length(d - (b - a) * t) / .0036)) * z * (1. - .60 * t);       // from the nose to the corner of the mouth
  h += (.0021 * up * exp(-sq((ax - .0405) / .0135) - sq((f.y + .0300) / .0115)) + .00058 * uMood.w * exp(-sq((ax - .0310) / .0120) - sq((f.y + .0100 - .12 * abs(ax - .0310)) / .0030))) * z;       // the apple of the cheek, and the roll it pushes up under the eye: this is where a smile is true
  float s = uMood.w * smoothstep(.0455, .0500, ax) * (1. - smoothstep(.0560, .0640, ax)) * exp(-sq((f.y + .001) / .0095)); h -= .00022 * s * pow(.5 + .5 * cos(atan(f.y + .001, ax - .036) * 17.), 3.);      // laughter around the eyes
  h -= .00016 * uMouth.w * exp(-sq((ax - .0085) / .0042) - sq((f.y - .0010) / .0065)) * pow(.5 + .5 * cos(f.y * 1250. + ax * 420.), 2.) * z;                                                                             // bridge of the nose
  return h;
}
/** metres behind the line where the shells of hair leave the skin: forehead (steep, for his mask has single hairs there), temple, then the foot of the sideburn or, from the ear on, the neck. Down there it gets shorter bit by bit, and a sideburn reaches into a full beard */
float hairline(vec3 f, float beard) {
  float ax = abs(f.x), brow = 2. * (f.y - uRoots.y - .008 * exp(-sq((ax - .048) / .014))), temple = .0205 + .08 * f.y + 4.5 * f.y * f.y - f.z;
  float foot = f.y + mix(.002, .026, smoothstep(.3, .6, beard) * (1. - uBeardCut.x)), neck = f.y + .044 - .084 * smoothstep(-.052, -.022, f.z);
  return min(max(brow, temple), .48 * mix(neck, foot, smoothstep(.003, .008, f.z)));
}
/** everything the skin of the head carries. px: metres per pixel, mk: occlusion, brows and lashes, lips; m2: beard, scalp */
void headSkin(vec3 p, vec3 f, float px, vec4 mk, vec2 m2, vec3 hair, float beard, float fade, float wet, inout vec3 col) {
  vec3 whose = uBuild[3].xyz * 9.;          // no two men have their blotches, patches and bays in the same places
  float ax = abs(f.x), blood = uMood.x, near = 1. - smoothstep(.0009, .0030, px), clear = 1. - smoothstep(.0040, .0120, px), n1 = vn(p * 60. + whose), n2 = vn(p * 210. + 5. + whose), dark = 1. - smoothstep(.05, .32, col.g);
  gAO = mix(gAO, 1., .55 * smoothstep(.25, .85, gAO) * smoothstep(0., .030, f.z));          // the lamps outside are wide: a shallow hollow in a face is hardly darker than the rest of it, only a real crease is
  // ---- colour of the living: red where the blood is close, yellow over the bone, a little violet around the eyes
  float red = .95 * ball(f, vec3(.041, -.030, .066), vec3(.022, .017, .034)) + 1.0 * ball(f, vec3(0., -.037, .103), vec3(.0155, .0110, .0170)) + .45 * ball(f, vec3(0., -.104, .078), vec3(.018, .012, .020)) + .9 * smoothstep(.074, .084, ax);
  col *= uTone * (.955 + .09 * n1); col = mix(vec3(dot(col, vec3(.3, .6, .1))), col, .91); col = mix(col, col * mix(vec3(1.13, .80, .74), vec3(1.16, .98, .94), dark * near), clamp(red * (.42 + .75 * blood + .16 * max(uMouth.y, 0.)) * (.76 + .48 * n1) + .30 * blood, 0., 1.) * .72); col = mix(col, col * vec3(1.02, 1.02, .92), .7 * smoothstep(.028, .050, f.y));
  float pit = ball(f, vec3(.0300, .0010, .0760), vec3(.0205, .0125, .0300)); col *= mix(vec3(1.), vec3(.89, .82, .81), pit * .45) * mix(vec3(1.), vec3(.94, .90, .91), ball(f, vec3(.0265, -.0125, .0800), vec3(.0120, .0042, .0200)) * .50);
  if (near > 0.) {          // skin is blotched, a doll's is not. Freckles and a mole lie in it, not on it: pale, warm and without an edge
    col *= 1. + (n2 - .5) * vec3(.042, .078, .086) * near;
    vec2 cell = floor(f.xy * 390.), at = fract(f.xy * 390.) - .5 - .28 * vec2(h31(vec3(cell, 1.)) * 2. - 1., h31(vec3(cell, 2.)) * 2. - 1.); float dot1 = h31(vec3(cell, 3.)), spots = uMark.x * smoothstep(.14 + .26 * dot1, .0, length(at)) * step(.45, dot1) * ball(f, vec3(.024, -.017, .084), vec3(.026, .015, .032)) * near; col *= mix(vec3(1.), vec3(.80, .64, .52), spots); col = mix(col, col * vec3(.50, .36, .30), smoothstep(.0014, .0004, length(f.xy - uMark.yz)) * step(.02, f.z) * near);
  }
  // ---- lips
  float crease = .5; if (px < .0030) crease = vn(mk.b > .04 ? vec3(f.x * 1150., f.y * 130., 2.) : vec3(atan(p.x, p.z + .032) * 210., p.y * 95., 3.));       // on the lips their creases, everywhere else the hair that runs down from the crown
  float lip = smoothstep(.12, .88, mk.b), mid = -.0702 - .0021 * clamp((f.z + .004) / .092, 0., 1.2), slit = .0034 + px * .6, inn = exp(-sq((f.y - mid) / slit)) * (.0034 / slit) * step(.060, f.z) * (1. - smoothstep(.022, .027, ax));
  col = mix(col, col * uLip * mix(.90, 1.10, smoothstep(-.0690, -.0745, f.y)) * (1. + (crease - .5) * .16 * near), lip * .85); col = mix(col, col * vec3(.70, .46, .46), inn * lip * .70);
  // ---- brows: single hairs, up at the nose, then outwards. Whatever is thinner than a pixel gets wider and paler, so it cannot flicker
  float from = .0112 + .0021 * uBuild[2].y, t = clamp((ax - from) / (.0530 - from), -.12, 1.16), by = .0158 - .0009 * uBuild[1].y + .0074 * sin(clamp(t * 1.12, 0., 1.3) * 1.9) - .0075 * pow(max(t, 0.), 3.2) + uBrowCut.x * .0031 * sin(3.1416 * clamp(t, 0., 1.)) + uBrowCut.y * .0042 * (t - .45);          // a heavy ridge carries them low; however far apart they begin, all end at the temple
  float th = .0046 * uBrowCut.z * (1. - (.58 + .17 * uMark.w) * pow(max(t, 0.), 1.7)), wide = th + px * .6, v = (f.y - by) / wide, hairs = .5; if (px < .0013) hairs = mix(.5, vn(vec3((ax - (f.y - by) * mix(.20, 2.5, smoothstep(-.05, .85, t))) * 980., f.y * 240., 7.)), 1. - smoothstep(.0004, .0013, px));
  float brow = smoothstep(1.25, .30, abs(v) + (hairs - .5) * 1.15) * smoothstep(-.10, .10, t + (hairs - .5) * .12) * smoothstep(1.12, .80, t) * step(.03, f.z) * (th / wide); brow *= 1. - uBrowCut.w * smoothstep(.0011, .0006, abs(ax - .0425 + (f.y - by) * .35)) * step(0., f.x);
  col = mix(col, hair * .60 + col * .04, brow * (.70 + .28 * hairs)); float lash = mk.g * step(abs(f.y), .0076) * step(.0160, ax) * step(ax, .0480); lash *= mix(.17, .82, step(0., f.y)) * (1. - smoothstep(.0380, .0435, ax));
  float u = (ax - EYE.x) / .0146, rim = f.y - opening(u).x; lash = max(lash, .74 * (1. - smoothstep(.0012, .0050, px)) * smoothstep(.0021, .0006, rim) * smoothstep(-.0032, -.0008, rim) * smoothstep(-.88, -.42, u) * smoothstep(.92, .70, u) * step(.05, f.z)); col = mix(col, vec3(.016, .009, .007), lash);       // lashes: a dark line along the upper lid
  gAO = mix(gAO, max(gAO, .82), shut() * ball(f, vec3(.0300, .0110, .0760), vec3(.0200, .0090, .0300)));                                                                                                // a closing lid unrolls the crease above it
  // ---- beard: a shadow, stubble or a coat of hair, and as he likes to wear it
  float str = .5, dots = .5; if (px < .0016) {          // locks of a beard and the single hairs in them. Stubble has no locks yet, only its dots
    dots = mix(.5, vn(vec3(p.x * 1500., p.y * 620., p.z * 1500.)), 1. - smoothstep(.0004, .0012, px));
    str = mix(.5, mix(dots, vn(vec3(p.x * 760., p.y * 210. + p.z * 120., p.z * 760.)), mix(.22, .62, smoothstep(.15, .55, beard))), 1. - smoothstep(.0005, .0016, px));
  }
  float rag = ((n2 - .5) * .0030 + (n1 - .5) * .0034) * clear + (str - .5) * .0090, cheek = smoothstep(-.0060, .0085, ax + rag - .0335 + .0120 * smoothstep(-.078, -.118, f.y) + .0050 * smoothstep(-.070, -.054, f.y)), lipz = smoothstep(-.0660, -.0600, f.y) * (1. - cheek), below = smoothstep(.040, .062, f.z) * smoothstep(.0340, .0260, ax) * smoothstep(-.0720, -.0780, f.y);
  float patch1 = smoothstep(-.0838, -.0925, f.y + rag * .5 + .0050 * exp(-sq((ax - .0125) / .0060)) - .0040 * exp(-sq(ax / .0050))), wear = mix(m2.r, patch1, below) * (1. - uBeardCut.x * cheek) * (1. - uBeardCut.y * lipz) * (1. - uBeardCut.z * below);
  float full = wear * beard * (1. + .9 * (1. - smoothstep(.55, .95, wear)) * (.5 - n2) * near);          // where it is thin it grows in patches
  float coat = clamp(full * .89 * (.48 + .62 * smoothstep(.04, .60, full)) + (str - .5) * full * (2.6 - 2. * full), 0., .95) * (1. - smoothstep(.25, .75, lip + (.5 - str) * .6));       // it ends hair by hair, a few hang over the lip. Even the thickest stays below the limit between its locks: one that is full everywhere is a dark plate
  col *= mix(vec3(1.), vec3(.86, .885, .92), wear * mix(.45, 1., smoothstep(.02, .20, beard)) * (1. - coat) * .72);          // a shaved jaw is cooler, too: what grows under the skin shows
  vec3 tress = hair * mix(vec3(.50), vec3(1.75, 1.50, 1.30), str * str + .35 * (dots - .5)) + vec3(.0125, .0080, .0050) * str * (.45 + 1.1 * n2);          // no two hairs have one colour: dark at the root, pale and warm where the light gets, and whole locks differ
  col = mix(col, tress + col * .06, coat);
  float fall = mix(.5, crease, 1. - smoothstep(.0005, .0018, px)) - .5, line = smoothstep(.12, .95, m2.g + fall * .85 * smoothstep(0., .25, m2.g) * (1. - .5 * smoothstep(.7, 1., m2.g))), scalp = line * fade * (.66 + .5 * str) * mix(.42, 1., smoothstep(-.020, .060, f.y));             // a fade: shorter towards the neck; and no line at the forehead, only fewer hairs
  scalp *= mix(1., smoothstep(-.060, -.036, f.y + fall * .016), step(f.z, 0.));             // nor one in the neck
  float in1 = hairline(f, beard) + ((n1 - .5) * .0070 + (n2 - .5) * .0045 * clear) * smoothstep(.004, .030, f.z), under = uRoots.x * (1. - smoothstep(.076, .079, ax) * smoothstep(.040, .034, f.y)), roots = under * smoothstep(-.0095, .0025, in1 + fall * .009 + (str - .5) * .005), dense = under * smoothstep(-.002, .005, in1);             // what a shell covers, ears left out: it ends in short hair of his own, never on bare skin, and nobody's line is drawn with a compass: tufts and bays of one or two centimetres
  scalp = clamp(max(scalp, roots * (.82 + .26 * str + .12 * dense)), 0., .95 + .035 * dense); col = mix(col, hair * (.7 - .25 * dense) + col * (.1 - .07 * dense), scalp);          // where it is dense no skin shines through: black hair has no brown rim
  gAO *=1. - .22 * under * smoothstep(-.011, .001, in1);
  // ---- gloss: a little oil on forehead and nose, dull cheeks, moist lips, no plastic anywhere. Sweat and rain begin where the oil is
  float oil = .55 * smoothstep(.030, .055, f.y) * (1. - smoothstep(.030, .058, ax)) + .75 * ball(f, vec3(0., -.018, .100), vec3(.0120, .0300, .0220)) + .30 * ball(f, vec3(.044, -.014, .066), vec3(.016, .011, .024)), furry = max(max(coat, scalp), brow), sweat = smoothstep(.40, .85, wet) * min(.40 + oil, 1.);
  gRough = mix(.64, .53, oil) - sweat * (.08 + .14 * n2) + (n1 - .5) * .08 + (n2 - .5) * .12 * near; gRough = mix(gRough, .50 - .06 * crease, lip); gRough = mix(gRough, .80, furry); gSpec = (mix(.56, .78, max(oil * .8, lip)) + .16 * sweat) * (1. + (n2 - .5) * .60 * near) * (1. - .62 * furry) * (1. - .5 * pit); gSkin = 1. - .75 * furry;          // a highlight on skin is broken, only one on plastic is whole
  float nook = clear * ball(f, vec3(.0236, -.0738, .0770), vec3(.0054, .0036, .0180)); gAO *= 1. - .12 * nook; gSpec *= 1. - .85 * nook; gRough = mix(gRough, .72, nook);                                              // the corners of the mouth lie in the shade
  float soft = (1. - lip) * step(0., f.z) * min(ball(f, vec3(.050, -.030, .060), vec3(.019, .020, .036)) + ball(f, vec3(.044, -.062, .062), vec3(.018, .024, .036)), 1.), broad = min(soft + .8 * (1. - lip) * ball(f, vec3(.053, -.056, .038), vec3(.026, .030, .036)), 1.); gSoft = mix(.14 * (1. - lip) * smoothstep(0., .030, f.z), .58, broad); gAO = mix(gAO, 1., .55 * broad);                             // a cheek is round down to the jaw: light forgets half of every ledge and pit the sculpt has there, and a trace of them everywhere else
  float ear = smoothstep(.0690, .0740, ax) * smoothstep(.012, .002, f.z) * smoothstep(-.056, -.044, f.y) * smoothstep(.034, .026, f.y); gSoft = max(gSoft, .40 * ear); gAO = mix(gAO, 1., .35 * ear);          // light shines through an ear: its folds are soft, and none of them is black
  float canthus = clear * step(.050, f.z) * exp(-sq((abs(ax - EYE.x) - .0146) / .0030) - sq((f.y - .0010) / .0034)); gAO *= 1. - .18 * canthus; gSpec *= 1. - .9 * canthus; col *= mix(vec3(1.), vec3(.86, .72, .68), canthus);          // the corners of the eyes lie in the shade like those of the mouth
  // ---- relief: pores, hairs, folds
  if (px < .0030) {
    float e = max(.0004, px * .6), k1 = (1. - smoothstep(.0004, .0011, px)) * (1. - lip) * (1. - furry), k2 = near * .8 * (1. - lip), h = folds(f); vec3 g = vec3(folds(f + vec3(e, 0., 0.)), folds(f + vec3(0., e, 0.)), folds(f + vec3(0., 0., e))) - h; gBump = g / e * near;
    float groove = near * clamp(h * -1100., 0., 1.); gAO *= 1. - .40 * groove; col *= mix(vec3(1.), vec3(.82, .70, .66), groove);          // soft light has no shadows: what makes a frown readable in it is that little light gets into a fold
    float a = vn(p * 820.), b = vn(p * 330. + 3.), bead = k1 * sweat * smoothstep(.55, .75, a); gRough = mix(gRough, .24, .6 * bead); gBump += k1 * (.17 + .15 * sweat) * (vec3(vn(p * 820. + vec3(.5, 0., 0.)), vn(p * 820. + vec3(0., .5, 0.)), vn(p * 820. + vec3(0., 0., .5))) - a) + k2 * .060 * (vec3(vn(p * 330. + vec3(3.5, 3., 3.)), vn(p * 330. + vec3(3., 3.5, 3.)), vn(p * 330. + vec3(3., 3., 3.5))) - b);
    gBump += vec3((crease - .5) * .20 * lip, 0., 0.) * near + vec3(str - .5, (dots - .5) * .4, str - .5) * coat + vec3(hairs - .5, (hairs - .5) * .5, 0.) * brow * .6;
  }
  gBump -= .75 * soft * normalize(vec3((f.x < 0. ? -1. : 1.) * sq(ax / .046), (f.y + .020) * 6., 1.));
  // ---- inside of the mouth: gums, a tongue, and only then the dark
  vec3 c = (f - vec3(0., -.0722, .054)) / vec3(.0262, .0148, .0295); float hollow = smoothstep(1.16, .98, length(c)), deep = smoothstep(.074, .030, f.z), back = c.y + .10 + .95 * sq(c.x), tongue = smoothstep(.07, -.07, back) * smoothstep(.86, .66, abs(c.x));
  vec3 flesh = mix(vec3(.36, .105, .095), vec3(.56, .185, .175) * (.86 + .28 * n2), tongue) * mix(1., mix(.09, .66, tongue), deep) * mix(.30, 1., smoothstep(.04, .30, uMouth.x));
  flesh *= mix(1., .60, dark) * mix(1., .45, smoothstep(.55, .98, abs(c.x))) + tongue * (.34 * exp(-sq((back + .16) / .13)) - .30 * exp(-sq(c.x / .07)) - .42 * smoothstep(-.25, -.62, back));       // its back is round and wet, with a furrow, and sinks behind the lower teeth
  col = mix(col, flesh, hollow); gAO = mix(gAO, mix(.80, mix(.30, .62, tongue), deep), hollow); gSkin *= 1. - .3 * hollow; gRough = mix(gRough, .34, hollow); gSpec = mix(gSpec, mix(.5 * (1. - deep), .40, tongue), hollow); gBump *= 1. - hollow;
}
`,FRAG_LIGHT:h_,FRAG_LAMP:g_()},e1={VERT:d_+f_+`
vec3 toothWarp(vec3 p) {
  vec3 q = p - HO; float low = step(q.y, -.0765); return jaw(q, low) + vec3(q.x * (.15 * max(uMouth.z, 0.) + .05 * max(uMouth.y, 0.) + .08 * max(uBuild[2].w, 0.)) * (1. - low), stretch(q) + mix(-.0017 * smoothstep(0., .25, uMouth.x + uMouth.w), .0044 * smoothstep(.10, .42, uMouth.x), low), 0.);
}
`,VERT_NORMAL:`
vRestT = vec4(normalize(cross(vec3(.0001, 1., 0.), normal.xyz)), 1.); objectTangent = vRestT.xyz;
if (region.x > 6.5) gWarp = toothWarp(position);
else { float s = position.x < 0. ? -1. : 1.; vec3 c = HO + EYE * vec3(s, 1., 1.); objectNormal = look(objectNormal, s); objectTangent = look(objectTangent, s); gWarp = look(position - c, s) * (1. - .13 * shut()) + c - position; }          // behind closed lids the ball steps back
`,FRAG:d_+p_+`
uniform vec3 uIris; float gEye;                                                   // gEye: how much of the lamp beside the lens it mirrors
/** the teeth of one side along the unrolled arch: from, to, then how short an upper one is: at its middle, and how much more at its corners. A table that is read and no chain of ?:, so that the D3D11 compiler has no choice between constants to carry on into every sum behind it */
const vec4 TOOTH[4] = vec4[4](vec4(0., .366, 0., 0.), vec4(.366, .690, .075, 0.), vec4(.690, 1.020, .02, .10), vec4(1.020, 1.440, .02, .10));
/** two rows of single teeth: the arch is unrolled, every tooth is a little dome */
vec3 teeth(vec3 f, float px) {
  float top = step(-.0765, f.y), a = asin(clamp(abs(f.x) / mix(.0208, .0232, top), 0., 1.)), v = top > .5 ? (f.y + .0742) / .0142 : (-.0792 - f.y) / .0088; a *= mix(1.42, 1., top);
  vec4 s = TOOTH[int(step(.366, a) + step(.690, a) + step(1.020, a))]; float u = (a - s.x) / (s.y - s.x), rim = min(u, 1. - u), soft = clamp(px * 90., .05, .45), n = fract(sin((s.x + top) * 91.7) * 437.5);
  float q = abs(2. * u - 1.), end = .10 * q * q * q + (top < .5 ? .05 * n : s.z + s.w * q), bite = smoothstep(-.02 - px * 40., .03 + px * 40., v - end);       // no two end at the same height: between their tips it is dark
  float gap = mix(1., smoothstep(0., soft + .05, rim + .10 * v), .74 * (1. - .6 * smoothstep(.0006, .0020, px))), gum = smoothstep(.78, .90, v - .10 * (1. - q * q));
  float veil = top > .5 ? smoothstep(-.0005, .0052, -.0684 + .0038 * uMouth.w + .0012 * uMouth.x + .0009 * max(uMouth.y, 0.) - f.y) : .85 * smoothstep(.60, .05, v);       // the shade of the lip in front of them
  gBump = vec3((u - .5) * .9 * (f.x < 0. ? -1. : 1.), 0., 0.) * (1. - smoothstep(.0006, .0020, px)); gRough = mix(.27, .42, gum); gSpec = .75 * bite; gAO = 1.; gSkin = .35;
  vec3 ivory = vec3(.68, .620, .525) * (.92 + .12 * n) * mix(vec3(1.), vec3(.96, .91, .82), step(.690, a) * step(a, 1.020)) * mix(.84, 1., smoothstep(.02, .20, v - end)) * gap;
  return mix(vec3(.045, .014, .012), mix(ivory, vec3(.42, .150, .135), gum) * mix(.46, 1., veil), bite) * smoothstep(.034, .083, f.z) * mix(.30, 1., smoothstep(.0, .30, uMouth.x + .5 * uMouth.w + .4 * max(uMouth.z, 0.)));
}
/** A wet ball in the shade of its lids. V: towards the lens, in the space of the resting ball. The cornea bends that look, and iris and pupil lie flat behind it: seen from the side they move under the glass */
vec3 eyeball(vec3 f, float px, vec3 skin, vec3 V) {
  float s = f.x < 0. ? -1. : 1.; vec3 d = normalize(f - EYE * vec3(s, 1., 1.)), m = look(d, s); m.x *= s; float c = cos(uBuild[2].x * .11), n = sin(uBuild[2].x * .11); m.xy = vec2(m.x * c + m.y * n, m.y * c - m.x * n);
  float r = acos(clamp(d.z, -1., 1.)), z = .0125 * sqrt(max(1. - m.x * m.x, .02)); vec2 rims = opening(m.x * .856) / z;
  float h = atan(m.y, max(m.z, .001)), over = asin(clamp(rims.x, -1., 1.)) - uLids.x - h, under = h - asin(clamp(rims.y, -1., 1.)) - uLids.y, blur = .03 + px * 55.;
  float c1 = dot(V, d); vec3 in1 = d * (.75 * c1 - sqrt(1. - .5625 * (1. - c1 * c1))) - .75 * V; vec2 q = d.xy + in1.xy * max(d.z - .8916, 0.) / max(-in1.z, .25);          // .8916: the plane of the iris, as far out as its rim
  float l = min(length(q), 1.), ri = asin(l), fib = .5; vec2 ray = q / max(l, .001); if (px < .0030) fib = vn(vec3(ray * 7., ri * 9.)) * .6 + vn(vec3(ray * 19., ri * 5. + 8.)) * .4; vec3 iris = (uIris + vec3(.013, .009, .006)) * mix(.62, 1.55, fib) * mix(1.40, .64, smoothstep(-.32, .34, q.y)) + uIris * vec3(1.1, .75, .4) * smoothstep(.10, .0, abs(ri - .235)) * .55;
  iris *= mix(1., .26, smoothstep(.345, .475, ri)); vec3 white = mix(vec3(.62, .585, .560), vec3(.53, .36, .320), .55 * smoothstep(.55, 1.02, abs(m.x))) * (.95 + .10 * vn(d * 21.)); white = mix(white, vec3(.44, .20, .175), smoothstep(-.80, -.94, m.x));
  float out1 = smoothstep(.470 - blur, .470 + blur, r); vec3 col = mix(mix(iris, vec3(.004), smoothstep(.185 + blur, .185 - blur * .7, ri)), white, out1);
  float shade = mix(.30, 1., smoothstep(-.02, .30, over)) * mix(.65, 1., smoothstep(-.02, .15, under)) * mix(1., .64, smoothstep(.62, .98, abs(m.x))); gEye = shade; gSpec = shade; gRough = mix(.30, .17, smoothstep(.55, .42, r)); gRough = mix(gRough, .30, smoothstep(.0008, .0030, px)); gAO = mix(.45, 1., shade);
  float lid = max(smoothstep(.02, -.05, over), smoothstep(.02, -.05, under)); gEye *= 1. - lid; gRough = mix(gRough, .55, lid); gSkin = max(lid, .30 * out1);          // light creeps into the white too, and the lawn must not paint it green
  return mix(col * shade, skin * mix(vec3(.72, .57, .54), vec3(.17, .12, .11), smoothstep(.0, -.03, over)), lid);
}
`,FRAG_LIGHT:h_,FRAG_LAMP:g_(`
  float g = dot(reflect(-V, normal), L); outgoingLight += gEye * (1. - gSkin) * soft * diffuseColor.rgb + close * gEye * vec3(1.7, 1.75, 1.85) * (smoothstep(.975, .989, g) + .06 * smoothstep(.94, .985,dot(reflect(-V, normal), normalize(vec3(.46, -.34, .82)))))
    + gEdge * (1. - close) * gEye * vec3(.12, .124, .13) * smoothstep(.80, .98, g);`)},t1=e=>new O(e[0],e[1],e[2],e[3]),n1=()=>({value:t1([0,0,0,0])}),r1=[`#38220f`,`#4d2f16`,`#5e3b1c`,`#2c1a0d`,`#6b4d22`,`#5c5a34`,`#55665f`,`#4e6677`],i1=[[.9,.3,-.1,.1,.9,.6,-.2,-.2,-.3,.2,.3,.4,.2,-.1,.1,.4,-.2,.5,-.4,.6],[-.7,.5,.6,-.6,-.5,.2,-.3,.9,.2,-.3,-.5,-.2,.1,.9,.3,-.2,-.7,.9,.2,-.3],[.1,-.6,-.5,1,.1,-.5,.4,-.8,.1,.4,.5,0,-.4,-.5,.2,.1,.8,-.8,.7,.2],[-.4,-.1,0,-.3,-.9,-.1,.2,0,.9,.3,-.2,-.1,1,0,-.5,.3,.4,-.3,.9,-.7],[.5,.8,.4,-.1,.3,.9,-.6,.4,-.7,-.1,.1,.3,.4,.6,.5,-.3,.6,.2,-.9,.9],[-.1,-.3,.1,.4,-.2,-.3,1,-.3,.4,.5,1,.7,.3,-.7,-.3,0,.1,-.9,.3,-.5],[.3,-.7,.8,.2,.5,.3,-.5,-.5,-.9,-.5,.2,-.6,-.1,.3,.8,.5,-.4,.7,-.6,.1]],a1=e=>t=>{if(!e)return 0;let n=Math.sin(e[0]*91.7+e[1]*57.3+e[2]*23.9+e[3]*71.1+t*12.9898)*43758.5453;return(n-Math.floor(n))*2-1};function o1(e){let t=a1(e.face),n=t(40),r=t(41);return[1.05+n*.042,1.05+r*.032-n*.012,1.05+t(42)*.03]}function s1(e){let t=e.face,n=a1(t),r=e=>n(e)*.5+.5,i=i1[Math.floor(r(1)*.9999*i1.length)].map((e,r)=>t?Math.max(-1.4,Math.min(1.4,e*.95+(r<4?t[r]:n(20+r))*.6)):0),a=e.skin>2,o=e=>({value:new G(e)}),s=n(2)*.045,c=1+n(3)*.05,l=e.skin<2&&r(4)>.62,u=+(r(5)>.86),d=e.beard>.5,f=Math.floor(r(6)*4);return{uBuild:{value:[0,4,8,12,16].map(e=>t1(i.slice(e,e+4)))},uIris:o(r1[l?4+Math.floor(r(7)*3.999):a?[3,0,3][Math.floor(r(7)*2.999)]:Math.floor(r(7)*3.999)]),uBrowCut:{value:t1([n(8),n(9),1.01+n(10)*.28,u])},uBeardCut:{value:t1(d?[[0,0,0,1],[.92,0,0,1],[.35,0,0,1],[.75,.55,0,1]][f]:[0,0,0,1])},uMark:{value:t1([e.skin<2?Math.max(0,n(11)):0,r(15)<.35?(.034+r(12)*.014)*(n(13)<0?-1:1):9,-.028-r(14)*.045,n(16)])},uRoots:{value:new w(e.hair&&e.hair!==`mohawk`?1:0,e.hair===`afro`?.076:.068)},uLip:{value:new G().setRGB(...a?[.88,.7,.68]:[.93,.67,.64])},uTone:{value:new G().setRGB(c*(1+s),c,c*(1-s))},uMouth:n1(),uBrows:n1(),uLids:n1(),uMood:n1()}}var $=256,c1=8,l1=.512,u1=1,d1=.6,f1=(e,t)=>(e%t+t)%t;function p1(e,t,n){let r=new Float32Array(e*t),i=new Float32Array(e*t),a=e=>e*e*e*(e*(e*6-15)+10);for(let e=0;e<r.length;e++){let t=Math.sin(e*12.9898+n*78.233+1)*43758.5453*Math.PI*2;r[e]=Math.cos(t),i[e]=Math.sin(t)}return(n,o)=>{let s=Math.floor(n),c=Math.floor(o),l=n-s,u=o-c,d=f1(s,e),f=f1(s+1,e),p=f1(c,t)*e,m=f1(c+1,t)*e,h=a(l),g=r[p+d]*l+i[p+d]*u,_=r[p+f]*(l-1)+i[p+f]*u,v=r[m+d]*l+i[m+d]*(u-1),y=r[m+f]*(l-1)+i[m+f]*(u-1),b=g+(_-g)*h;return(b+(v+(y-v)*h-b)*a(u))*1.5}}function m1(t,n,r,i){let a=new Float32Array($*$),o=new Uint8ClampedArray($*$*4),s=255*$/(4*n*r),c=0,l=0;for(let e=0;e<a.length;e++)c+=(a[e]=t(e%$/$,Math.floor(e/$)/$))/a.length;for(let e of a)l=Math.max(l,Math.abs(e-c));for(let e=0;e<$;e++)for(let t=0;t<$;t++){let n=e*$+t,r=f1(e+1,$)*$+t,u=f1(e-1,$)*$+t,d=e*$+f1(t+1,$),f=e*$+f1(t-1,$);o[n*4]=127.5+(a[d]-a[f])*s,o[n*4+1]=127.5+(a[r]-a[u])*s,o[n*4+2]=127.5*(1+(a[n]-c)/l),o[n*4+3]=255*i(t/$,e/$)}let u=new gn(new Uint8Array(o.buffer),$,$,se);return u.wrapS=u.wrapT=e,u.magFilter=j,u.minFilter=sr,u.generateMipmaps=!0,u.needsUpdate=!0,u}var h1=()=>{let e=p1(48,48,3),t=p1(20,20,5);return m1((e,t)=>{let n=e*c1,r=t*c1,i=Math.floor(r),a=n+(i&1)*.5,o=a-Math.floor(a)-.5,s=r-i-.5,c=Math.min(1,Math.max(0,(.62-Math.abs(e-.5)-Math.abs(t-.5))*5));return 6e-5*Math.cos(n*Math.PI*4)-(2e-4+26e-5*c)*Math.exp(-(o*o*16+s*s*18))},.032,u1,(n,r)=>.5+.34*e(n*48,r*48)+.26*t(n*20,r*20))},g1=()=>{let e=e=>Math.sqrt(e*e+.004),t=p1(4,3,11),n=p1(9,2,1),r=p1(6,3,2),i=p1(3,3,7),a=p1(7,7,21),o=p1(19,19,23);return m1((a,o)=>{let s=t(a*4,o*3)*.55;return .0085*e(n(a*9+s,o*2+s*.5))+.007*e(r(a*6+o*6+s,o*3))*(.5+.5*i(a*3,o*3))},l1,d1,(e,t)=>.5+.4*a(e*7,t*7)+.25*o(e*19,t*19))},_1=null,e0=()=>_1??={uKnit:{value:h1()},uFold:{value:g1()}},t0={VERT:`
varying vec2 vFold;                                                    // how loose the cloth hangs here, how much a joint squeezes it`,VERT_FOLD:`
  vFold = vec2(loose, 0.);
  #ifdef USE_SKINNING
    vFold.y = clamp(1.5 * (3. - dot(skinMatrix[0].xyz, skinMatrix[0].xyz) - dot(skinMatrix[1].xyz, skinMatrix[1].xyz) - dot(skinMatrix[2].xyz, skinMatrix[2].xyz)), 0., 1.);
  #endif`,FRAG:`
uniform sampler2D uKnit, uFold; uniform vec3 uSway; uniform float uFlap;
varying vec2 vFold;
vec4 gSeam;                                                            // the nearest seam: the direction across it, and how far away it is
void seam(float d, vec3 across) { if (abs(d) < abs(gSeam.w)) gSeam = vec4(across, d); }
/** metres from the lower edge of the ribbed collar, over the cloth and not through the air: below 0 is the collar. Its opening leans forward, from the nape to the throat */
float collar(vec3 p) { return length(vec2(p.x, (p.z + .02) * 1.03)) - .0948 + max(1.5116 - .282 * p.z - p.y, 0.); }
/** how far a point of a glove faces out of the back of the hand, -1 is the palm. The fingers are curled, their backs turn with them. u: metres along the arm, the wrist is at .54 */
float handBack(vec3 p, float u) { float bend = .9 * smoothstep(.625, .700, u), s = p.x < 0. ? -1. : 1.; return dot(vRestN, vec3(s * (cos(bend) + sin(bend)), cos(bend) - sin(bend), 0.) * .7071); }
/** what a glove is made of: x the strap around the wrist, y its end that closes on the back, z the back of the hand and no palm, w stretch cloth: around the cuff, between the fingers and along the edge of the hand. Sculpted by build_arm() in art/body.py */
vec4 glove(vec3 p, float u) {
  float o = handBack(p, u), soft = .0005 + gPx * .35, on = abs(u - .522), strap = smoothstep(.0128 + soft, .0128 - soft, on);
  float end = strap * smoothstep(.0095 + soft, .0095 - soft, on) * smoothstep(.0205 + soft, .0205 - soft, abs(p.z + .011)) * smoothstep(.15, .30, o);
  float side = (1. - smoothstep(.34, .50, abs(o))) * smoothstep(.548, .556, u), cuff = smoothstep(.541 + soft, .541 - soft, u);
  return vec4(strap, end, smoothstep(.15, .45, o), max(side, cuff) * (1. - strap));
}
/** the lacing of a boot: x a lace, y its light: less where another one crosses over it, z the ring of an eyelet, w the panel all of it lies on. Sculpted by boot_laces() in art/body.py */
vec4 laces(vec3 p) {
  float m = abs(p.x) - .1155, s = (.1045 - p.y) * .4930 + (p.z - .024) * .8700, row = s / .0138, i = floor(row), way = (1. - 2. * (row - i)) * .0150, soft = .0004 + gPx * .4;
  float a = smoothstep(.0022 + soft, .0022 - soft, abs(m - way) * .418), b = smoothstep(.0022 + soft, .0022 - soft, abs(m + way) * .418), odd = step(.25, fract(i * .5)), top = mix(b, a, odd), low = mix(a, b, odd);
  float ring = length(vec2(abs(m) - .0172, s - clamp(floor(row + .5), 0., 5.) * .0138)), panel = step(-.0080, s) * step(s, .0790) * step(.050, p.y), eye = smoothstep(.0042 + soft, .0042 - soft, ring) * panel;
  return vec4(max(top, low) * smoothstep(.0185, .0165, abs(m)) * step(-.0045, s) * step(s, .0745) * panel * (1. - eye), 1. - .55 * exp(-m * m * 28000.) * low * (1. - top), eye, panel);
}
/** pictures of knit per metre, how each of its sides runs over q: a row for every region, 6 is the glove. A table that is read and no choice between constants, like the teeth in visage.ts: the D3D11 compiler would carry each of them on into the lengths and logarithms behind it */
const vec4 THREAD[8] = vec4[8](vec4(31.25, 0., 0., 31.25), vec4(31.25, 0., 0., 31.25), vec4(62.5, 62.5, -15.625, 15.625), vec4(50., 0., 0., 25.), vec4(62.5, 0., 0., 62.5), vec4(31.25, 0., 0., 31.25), vec4(93.75, 0., 0., 93.75), vec4(93.75, 0., 0., 93.75));
/** gives a coloured surface its material. print: how much of this point is a printed number */
void tailor(vec3 p, float print, inout vec3 col) {
  float s = p.x < 0. ? -1. : 1., ax = abs(p.x), u = (ax - .187 - p.y + 1.438) * .7071, turn = .16297, rib = 0., hang = 0., squeeze = 0., deep = 0., tint = 0., rain = smoothstep(.5, .85, uWet); gSeam = vec4(0., 0., 0., 9.);
  // the cloth lies around an axis (trunk, arm, leg): c is where we are in the section, X the direction of c.x, B the way along; q are metres of cloth around and along
  vec2 c = vec2(p.x, p.z + .005), q; vec3 X = vec3(1., 0., 0.), B = vec3(0., 1., 0.), T; float along = p.y; vec4 thread = THREAD[int(gReg * (1. - step(5.5, gReg) * (1. - step(.505, u))))];          // the sleeve of a keeper, down to his glove, is knitted like the shirt
  bool arm = gReg > 5.5 || (gReg < 1.5 && p.y > 1.235 && (ax - .15) * .994 + (p.y - 1.5) * .111 > 0.);
  if (arm) { X = vec3(s * .7071, .7071, 0.); B = vec3(s * .7071, -.7071, 0.); c = vec2((ax - .187 + p.y - 1.438) * .7071, p.z + .015); along = u; turn = .0509; }
  else if (gReg > 2.5) { c = vec2(p.x - s * .11, p.z + .004); turn = .0509; }
  float round1 = atan(c.x, c.y); T = (X * c.y - vec3(0., 0., c.x)) / max(length(c), .001); q = vec2(round1 * turn, along);
  if (gReg > .5 && (gReg < 1.5 || (arm && u < .505))) {                 // ---- shirt: a knit that breathes
    hang = .40 + .80 * vFold.x; squeeze = 1.; deep = 1.; tint = .30; gRough = .80; gSpec = .42; gCloth = 1.;
    if (gReg < 1.5) {
      float yoke = p.y - 1.447 - .15 * max(p.z, 0.) + .25 * max(ax - .05, 0.);
      if (arm) seam(u - .1735, B); else { if (p.y > 1.38) seam(yoke, vec3(s * .24, .97, 0.)); if (yoke > 0.) { q = p.xz; T = vec3(1., 0., 0.); B = vec3(0., 0., 1.); } }      // shoulders: a piece of its own, front to back
      if (p.y > 1.235) seam((ax - .15) * .994 + (p.y - 1.5) * .111, vec3(s * .994, .111, 0.));
      else if (ax > .10) { float gore = abs(p.z + .002) - .031; seam(gore, vec3(0., 0., p.z < -.002 ? -1. : 1.)); float airy = smoothstep(.001, -.001, gore); deep += .8 * airy; tint += .22 * airy; col *= 1. - .05 * airy; }      // under the arm an airier strip down to the hem
      seam(p.y - .898 - .010 * smoothstep(.06, .19, ax), vec3(0., 1., 0.));          // the hem rises at the sides, hem_rise() in art/body.py
      if (p.y > 1.42) { float band = collar(p), in1 = smoothstep(.001, -.001, band); seam(band, vec3(p.x, -.09, p.z + .02) * 8.); rib = in1 * .8; hang *= 1. - in1; deep *= 1. - in1; }
    }
  } else if (gReg > 1.5 && gReg < 2.5) {                               // ---- shorts: woven, smoother and stiffer, fine ribs aslant
    hang = .35 + .55 * vFold.x; squeeze = .8; deep = .55; tint = .16; gRough = .64; gSpec = .56; gCloth = .7;
    if (p.y > .78) seam(p.x, X); if (ax > .12) seam(abs(p.z + .002) - .0270, vec3(0., 0., p.z < -.002 ? -1. : 1.)); if (p.z < -.02) seam((p.y - .775 - .45 * (ax - .03)) * .912, vec3(-s * .41, .912, 0.));
    seam(p.y - .6395, B); gAO *= 1. - .42 * smoothstep(.800, .872, p.y);                                    // and the shirt that hangs over them keeps the light off
  } else if (gReg > 2.5 && gReg < 3.5) {                               // ---- socks: thick ribs, dull and woolly
    hang = .10; squeeze = .35; deep = .9; tint = .26; rib = 1.; gRough = .95; gSpec = .20; gCloth = 1.35; seam(p.y - .4135, B);
  } else if (gReg > 3.5 && gReg < 4.5) {                               // ---- boots: a thin glossy skin over a knit, a hard plate below
    float mid = abs(p.x - s * .1155), plate = smoothstep(.0225, .0205, p.y), sock = smoothstep(.078, .090, p.y); q = vec2(p.z, p.y - mid); T = vec3(0., 0., 1.);
    deep = .8 * (1. - plate) * (1. + sock); tint = .26 * (1. - plate); gRough = mix(mix(.42, .82, sock), .26, plate); gSpec = mix(mix(.95, .35, sock), 1., plate); gCloth = .6 * sock;
    float ridge = (p.z + mid * .55) * 820., some = smoothstep(.062, .082, p.z) * (1. - plate) * smoothstep(.0050, .0022, gPx); gBump += T * cos(ridge) * .06 * some; col *= 1. + .03 * sin(ridge) * some;          // ridges on the toes, to grip the ball
    seam(p.y - .0225, vec3(0., 1., 0.)); if (p.y > .0265) { seam(p.z - .112 + mid * .7, T); seam(p.z + .018 - (p.y - .05) * .55, T); }
    vec4 tie = laces(p); if (tie.w > .5) seam(mid - .0248, vec3(p.x < s * .1155 ? -1. : 1., 0., 0.)); float cord = tie.x * smoothstep(.0060, .0025, gPx);
    gRough = mix(mix(gRough, .88, cord), .30, tie.z); gSpec = mix(gSpec, .25, cord); gCloth += .5 * cord; float twine = (p.z * .87 - p.y * .49 + mid * .6) * 3600., thin = cord * smoothstep(.0010, .0004, gPx); gBump += T * cos(twine) * .16 * thin; col *= 1. + .09 * sin(twine) * thin;          // woven cord
  } else if (arm) {                                                    // ---- gloves: dull foam inside, a smooth back with a ribbed shield and blocks over the knuckles, stretch cloth between them, a strap around the wrist
    vec4 made = glove(p, u); float outer = handBack(p, u), strap = made.x, back = made.z * (1. - strap), aa = u - .54 - .10 * (p.z + .015); q = vec2(p.z, u); T = vec3(0., 0., 1.);
    deep = mix(mix(.42, .16, back), .90, made.w); tint = mix(mix(.20, .06, back), .20, made.w); gRough = mix(mix(mix(.94, .52, back), .70, strap), .90, made.w); gSpec = mix(mix(mix(.22, .62, back), .45, strap), .20, made.w); gCloth = mix(.5 * (1. - back), .9, made.w);
    float roll = aa * 628., some = back * (1. - made.w) * smoothstep(.0215, .0245, aa) * smoothstep(.0650, .0620, aa) * smoothstep(.030, .027, abs(p.z + .014)) * smoothstep(.0085, .0035, gPx); gBump += B * cos(roll) * .11 * some; col *= 1. + .03 * sin(roll) * some;
    if (u > .548) seam((abs(outer) - .42) * .0118, outer < 0. ? -X : X);                                      // where back and palm meet the sides of the fingers
    if (outer > .3) { seam(aa - .0675, B); seam(aa - .0985, B); }                                             // the grooves of glove_foam() in art/body.py: shield, blocks, fingers
    else if (outer < -.3 && u > .55) { vec2 root = vec2(u - .572, p.z - .022); float away = max(length(root), .001); seam(away - .028, (B * root.x + vec3(0., 0., root.y)) / away); }          // and around the ball of the thumb
    seam(abs(u - .522) - .0130, u < .522 ? -B : B);
  }
  // ---- reads, for everybody, skin too: a read inside of a branch is what the D3D11 compiler cannot stand. The knit half a step softer than it need be: its rows must be gone before they are as thin as two pixels
  vec2 lag = vec2(dot(uSway, T), uSway.y) * vFold.x * .9;
  vec4 k = textureLod(uKnit, vec2(dot(q, thread.xy), dot(q, thread.zw)), max(log2(gPx * ${$}. * max(length(thread.xy), length(thread.zw))) + .5, 0.));
  float soft = max(log2(gPx * ${($/l1).toFixed(1)}), 0.); vec4 f = textureLod(uFold, (q - lag) * ${(1/l1).toFixed(6)}, soft), g = textureLod(uFold, (q.yx + vec2(.17, .05)) * ${(1/l1).toFixed(6)}, soft);
  if (gReg < .5) return;
  // ---- folds: they hang down where it is loose, breathe with the flutter of the cloth, and lie across where a joint squeezes it
  float gust = 1. + .55 * vFold.x * uFlap * sin(uTime * 15. + dot(p, vec3(17., 9., 13.))); hang *= gust; squeeze *= vFold.y;
  float dent = (f.z * 2. - 1.) * hang + (g.z * 2. - 1.) * squeeze; vec2 slope = ((f.xy * 2. - 1.) * hang + (g.yx * 2. - 1.) * squeeze * 1.2) * ${d1.toFixed(1)};
  gAO *= 1. - .34 * clamp(-dent, 0., 1.); col *= 1. + .13 * clamp(dent, -1., 1.);
  // ---- threads, thin under a printed number
  k.xyz = (k.xyz * 2. - 1.) * (1. - .8 * print); slope += (k.x * thread.xy + k.y * thread.zw) * deep * .032; col *= 1. + k.z * tint; gRough += (k.a - .5) * .16;
  float ribs = round1 * 92., fine = rib * smoothstep(.0024, .0010, gPx); slope.x += cos(ribs) * .34 * fine; col *= 1. + .10 * sin(ribs) * fine;
  gBump += T * slope.x + B * slope.y;
  // ---- seams: a groove with a row of stitches on either side. Wider and paler when it is thinner than a pixel
  float wide = .0013 + gPx * .45, e = gSeam.w / wide, line = exp(-e * e) * .0013 / wide * (1. - .7 * print), near = smoothstep(.0019, .0008, gPx) * (1. - print);
  float stitch = near * smoothstep(.0010, .0004, abs(abs(gSeam.w) - .0034)) * smoothstep(-.35, .15, sin((q.x + q.y) * 1745.)); gBump += gSeam.xyz * e * line * .9; col *= 1. - .36 * line; col = mix(col, col * 1.35 + .012, stitch * .7); gRough = mix(gRough, .55, stitch * .5);
  gRough = mix(gRough, .46, print * .8); gSpec = mix(gSpec, .75, print * .8);
  float soaked = rain * min(gCloth, 1.) * smoothstep(.15, .75, f.a); col *= 1. - .10 * soaked; gRough -= .20 * soaked; gSpec += .25 * soaked;          // rain lies on it in spots
}
`},n0=[.15,.45,.75],r0=[.07,.24],i0=[.205,1.33,-.005],a0=[.1,.85],o0=[.02,.055],s0=[.068,.088],c0=[.2,.14],l0=[.34,.1],u0=[.125,.02],d0=[.04,.12],f0=240*hn,p0=[-.3,.3],m0=.06,h0=.008,g0=n0.length+4,_0=1,ev=[1,-1],tv=[`L`,`R`],nv=Math.SQRT1_2,rv=new T(1,1,1),iv=ev.map(e=>new T(e*nv,-nv,0)),av=new tt,ov=new T,sv=new T,cv=new tt,lv=new tt,uv=new S;function dv(e,t){let n=e.attributes.position.array,r=e.attributes.skinIndex.array,i=e.attributes.skinWeight.array,{region:a}=e.attributes,o=e=>t.findIndex(t=>t.n===e),s=[o(`chest`),o(`spine`)],c=new Map,l=(e,t)=>{t>0&&c.set(e,(c.get(e)??0)+t)};for(let[e,u]of ev.entries()){let d=o(`arm`+tv[e]),f=o(`clav`+tv[e]),p=t[d].j,m=t.length+nn+e*g0,h=[...n0.map((e,t)=>m+t),d];for(let e=0;e<n.length/3;e++){let t=u*(n[e*3]-p[0]),o=n[e*3+1]-p[1],g=n[e*3+2]-p[2],_=(t-o)*nv,v=(t+o)*nv,y=Math.hypot(v,g),b=R(...o0,-v),x=a.getX(e)===_0?b*R(...l0,y)*R(...u0,Math.abs(n[e*3+2]))*R(...d0,u*n[e*3]):0,S=0;c.clear();for(let t=e*4;t<e*4+4;t++)r[t]===d?S+=i[t]:l(r[t],i[t]);if(!S&&!(x&&s.some(e=>c.has(e))))continue;let C=S*b*R(...s0,y)*R(...c0,_),w=n0.length*ft((_-r0[0])/(r0[1]-r0[0])),T=Math.min(n0.length-1,Math.floor(w));l(h[T],(S-C)*(1+T-w)),l(h[T+1],(S-C)*(w-T)),l(m+n0.length,C),s.forEach((e,t)=>{let n=c.get(e)??0;n&&x&&(c.set(e,n*(1-x)),l(m+n0.length+1+t,n*x))});let E=c.get(s[0])??0,D=Math.min(E,S/2)*(1-b);D>0&&(c.set(s[0],E-D),l(f,D));let O=Math.min(c.get(f)??0,c.get(m)??0);if(O>0){for(let e of[f,m])c.set(e,c.get(e)-O);l(m+g0-1,2*O)}let k=[...c].sort((e,t)=>t[1]-e[1]).slice(0,4),ee=k.reduce((e,t)=>e+t[1],0),A=k.map(e=>Math.round(e[1]/ee*255));A[0]+=255-A.reduce((e,t)=>e+t,0);for(let t=0;t<4;t++)r[e*4+t]=A[t]?k[t][0]:0,i[e*4+t]=A[t]??0}}}var fv=class{list=[];inverses=[];up=new w;constructor(e,t){let n=e=>new T(...t.find(t=>t.n===e).j);for(let[t,r]of ev.entries()){let i=e[`arm`+tv[t]],a=e[`clav`+tv[t]],o=n(i.name),s=e=>{let t=new b;return t.position.copy(o).sub(n(e.name)),t.matrixAutoUpdate=!1,t.updateMatrix(),e.add(t),this.list.push(t),this.inverses.push(new S().makeTranslation(-o.x,-o.y,-o.z)),t},c=n0.map(()=>s(a)),l=s(e.chest),u=s(e.chest),d=s(e.spine),f=s(a),p=new T(r*i0[0],i0[1],i0[2]).sub(o);c[0].matrixAutoUpdate=!0,c[0].updateMatrix=()=>{let n=i.quaternion,o=iv[t],s=-r*2*Math.atan2(n.x*o.x+n.y*o.y,n.w);s-=st*Math.ceil((s-f0)/st),lv.copy(n).multiply(cv.setFromAxisAngle(o,r*s)),c.forEach((e,t)=>{e.quaternion.copy(lv).multiply(cv.setFromAxisAngle(o,-r*s*n0[t])),e.matrix.compose(e.position,e.quaternion,rv)});let m=ov.copy(o).applyQuaternion(n).applyQuaternion(a.quaternion).y,h=R(.58,.98,r*ov.x),g=R(...a0,m),_=R(...p0,m);this.up.setComponent(t,g),f.quaternion.identity().slerp(lv,.5).multiply(cv.setFromAxisAngle(o,-r*s*n0[0]*.5)),f.matrix.compose(f.position,f.quaternion,sv.setScalar(1+m0*g));let v=c[0].matrix.elements,y=f.matrix.elements;for(let e=0;e<12;e++)y[e]=ar(((e%5?0:1)+v[e])/2,y[e],_);uv.compose(a.position,a.quaternion,rv).multiply(c[0].matrix),ov.copy(p).applyMatrix4(uv).sub(p).sub(l.position),ov.x=ar(ov.x,r*Math.max(r*ov.x,-.03),g),ov.x-=r*Math.max(0,r*ov.x-h0)*h,l.quaternion.copy(a.quaternion).multiply(c[0].quaternion).slerp(av,Math.max(g,h)),l.matrix.compose(sv.copy(p).applyQuaternion(l.quaternion).negate().add(p).add(l.position).add(ov),l.quaternion,rv),u.matrix.makeTranslation(sv.copy(u.position).addScaledVector(ov,g)),d.matrix.makeTranslation(sv.copy(d.position).addScaledVector(ov.applyQuaternion(e.chest.quaternion),g));for(let e of[...c,l,u,d,f])e.matrixWorldNeedsUpdate=!0}}}},pv=[`crop`,`quiff`,`side`,`afro`,`curlytop`,`mohawk`,`bun`,`long`],mv=[`#e4b69c`,`#d1a083`,`#bb8767`,`#966547`,`#6f4731`,`#4a2f24`],hv,gv,_v={};function ey(e){let t=e.index.array,n=e.attributes.region,r=[],i=[],a=new ie;for(let e=0;e<t.length;e+=3){let a=n.getX(t[e+2]);(a===5||a===7?i:r).push(t[e],t[e+1],t[e+2])}t.set(r),t.set(i,r.length),e.setDrawRange(0,r.length);for(let t in e.attributes)a.setAttribute(t,e.attributes[t]);return a.setIndex(e.index),a.setDrawRange(r.length,i.length),a}async function ty(e){let[t,n,r,i]=await Promise.all([hf(e),tp(`${e}_normal.webp`),tp(`${e}_mask.webp`),tp(`${e}_mask2.webp`)]),a=[`lod0`,`lod1`].map(e=>{let n=gf(t,e);un(n,t.bones),dv(n,t.bones);let r=n.attributes.uv.array;for(let e=1;e<r.length;e+=2)r[e]=65535-r[e];return n});return{pack:t,lod:a,eyes:a.map(ey),normal:n,mask:r,mask2:i,inv:rn.inverses(t.bones)}}async function ny(){let[e,t,n]=await Promise.all([ty(`player`),ty(`keeper`),hf(`hair`)]);hv=e,gv=t;for(let e of pv)_v[e]=[0,1].map(t=>{let r=gf(n,e+t),i=r.attributes.normal.array,a=new Float32Array(i.length/4);for(let e=0;e<a.length;e++)a[e]=i[e*4+3]/32767*12;return r.setAttribute(`edge`,new _(a,1)),ry(r),r})}function ry(e){let t=.3,n=[0,.115,-.01],r=e.attributes.position.array,i=e.attributes.normal.array,a=e.attributes.edge.array,o=e.index.array,s=new Float32Array(a.length);for(let e=0;e<3;e++){s.fill(99);for(let e=0;e<6;e++)for(let e=0;e<o.length;e++){let n=o[e],i=o[e%3==2?e-2:e+1];if(a[i]<=t){s[i]=0;continue}let c=Math.sqrt(Math.max(1e6*((r[n*3]-r[i*3])**2+(r[n*3+1]-r[i*3+1])**2+(r[n*3+2]-r[i*3+2])**2)-(a[i]-a[n])**2,0));s[i]=Math.min(s[i],a[n]<=t?c*(a[i]-t)/(a[i]-a[n]):s[n]+c)}for(let e=0;e<a.length;e++){let t=s[e],i=.4+.42*t+.03*t*t;if(a[e]<=i)continue;let o=n.map((t,n)=>r[e*3+n]-t),c=(a[e]-i)*.001/Math.hypot(...o);for(let t=0;t<3;t++)r[e*3+t]-=o[t]*c;a[e]=i}}let c=new ie().setAttribute(`position`,e.attributes.position).setIndex(e.index);c.computeVertexNormals();let l=c.attributes.normal.array;for(let e=0;e<a.length;e++)if(s[e]<18)for(let t=0;t<3;t++)i[e*4+t]=Math.round(l[e*3+t]*32767)}var iy=`varying vec3 vRest; varying vec3 vRestN; varying vec4 vRestT;`,ay=`
attribute vec4 region;
uniform vec3 uSway; uniform float uFlap; uniform float uTime;
${iy} flat varying float vReg;${t0.VERT}`,oy=`
vRest = position; vRestN = normal.xyz; vReg = region.x; transformed += gWarp;
{
  float r = region.x;
  float loose = 0.0;
  if (r > 0.5 && r < 1.5) loose = smoothstep(1.12, 0.86, position.y) + 0.55 * smoothstep(0.22, 0.33, abs(position.x)) * step(1.0, position.y);
  else if (r > 1.5 && r < 2.5) loose = 0.9 * smoothstep(0.86, 0.62, position.y);
  // skin hidden by the shorts is pulled in, so a high knee never pokes through the cloth
  if (r < 0.5) transformed -= normal.xyz * (0.021 * smoothstep(0.54, 0.612, position.y) + 0.010 * smoothstep(0.612, 0.68, position.y)) * smoothstep(1.02, 0.96, position.y) * step(abs(position.x), 0.26);
  // the waistband of the shorts hides under the shirt, whatever the hips do
  if (r > 1.5 && r < 2.5) transformed -= normal.xyz * 0.030 * smoothstep(0.842, 0.896, position.y);
  // and so is the upper arm inside the sleeve when the elbow bends
  if (r < 0.5) { float along = (abs(position.x) - 0.187 - position.y + 1.438) * 0.7071; transformed -= normal.xyz * 0.027 * smoothstep(0.216, 0.180, along) * smoothstep(-0.06, 0.0, along) * step(0.17, abs(position.x)) * step(1.0, position.y); }
  if (loose > 0.0) {
    float ph = dot(position, vec3(17.0, 9.0, 13.0));
    vec3 w = vec3(sin(uTime * 15.0 + ph), 0.4 * sin(uTime * 19.0 + ph * 1.3), sin(uTime * 17.0 + ph * 0.8 + 1.7));
    transformed += loose * (uSway + normal.xyz * w.x * 0.012 * uFlap + w * 0.007 * uFlap);
  }${t0.VERT_FOLD}
}`,sy=`
uniform vec3 uSkin;
${iy}
float gAO, gRough, gSkin, gPx;                                        // gPx: metres of him per pixel, fine detail fades out before it can flicker
float h31(vec3 p){ p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
`,cy=sy+`
uniform sampler2D uKit, uNum, uMask, uMask2;
uniform vec3 uHair, uShorts, uSocks, uBand, uAccent, uNumCol, uBoot, uShirt2, uGlove, uSleeve;
uniform float uBeard, uFade, uWet, uTime, uKeeper, uDirt, uCaptain;
uniform vec2 uUp;                                                     // how far the left and the right arm are up, see armpit.ts
flat varying float vReg; float gReg, gCloth;
float grey(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
/** 1 for black, navy, purple, dark red and dark green, 0 for all that is as light as orange, yellow or white */
float dusky(vec3 c) { return 1. - smoothstep(.10, .38, grey(c)); }
/** metres that a trim of that width lacks to be a pixel and a half wide, never more than three centimetres. Only for one that is brighter than its cloth */
float grow(float wide, vec3 cloth) { return clamp(1.1 * gPx - wide, 0., .03) * smoothstep(.04, .12, grey(uAccent) - grey(cloth)); }
`,ly=`
{
  vec4 mk = texture2D(uMask, vNormalMapUv);
  gReg = floor(vReg + 0.5); gAO = mk.r; gRough = 0.8; gSkin = 0.; gCloth = 0.; gSpec = 1.; gSoft = 0.; gBump = vec3(0.); gPx = length(fwidth(vRest));
  vec3 p = vRest, col = vec3(1.);
  float ax = abs(p.x);
  float far = smoothstep(14., 21., 2. * vViewPosition.z / projectionMatrix[1][1]), worn = 0.;      // metres the picture is high where he stands, as in fill(): 4.5 around a scorer, 12 in the close match camera, 25 in the wide one, 20 and more in the panorama
  // every texture fetch lives outside the branches: conditional fetches break the D3D11 shader compiler
  vec2 m2 = textureLod(uMask2, vNormalMapUv, max(2.2 * smoothstep(-.03, .03, vRest.z), log2(gPx * 400.))).rg;       // beard and hairline are painted with a hard edge, two millimetres a texel: on the face a softer copy, single hairs do the rest
  float back = step(vRestN.z + p.z * 3., 0.0);
  float isShort = step(1.5, gReg) * step(gReg, 2.5);
  vec2 kuv = vec2(mix(p.x, -p.x, back) / .9 + .5, 1. - (p.y - .84) / .72), kat = vec2((clamp(kuv.x, .002, .998) + back) * .5, clamp(kuv.y, .002, .998));
  vec3 kitCol = texture2D(uKit, kat).rgb, kitSoft = textureLod(uKit, kat, max(log2(gPx * 3200.), 0.)).rgb;      // kitSoft: the same place four pixels wide. The picture has 1138 texels a metre
  vec2 nq = mix(vec2((-p.x + .15) / .30, (1.425 - p.y) / .30), vec2((p.x - .062) / .10, (.79 - p.y) / .12), isShort);
  vec2 nin = step(vec2(0.), nq) * step(nq, vec2(1.));
  vec2 glyph = texture2D(uNum, vec2((clamp(nq.x, .004, .996) + isShort) * .5, clamp(nq.y, 0., 1.))).rg * nin.x * nin.y * mix(back, step(0., p.z), isShort);
  if (gReg < 0.5) {
    col = uSkin; gSkin = 1.;
    if (p.y > 1.415 && ax < .20) headSkin(p, p - HO, gPx, mk, m2, uHair, uBeard, uFade, uWet, col);
    else { col *= uTone * (.93 + .14 * vn(p * 70.)); gRough = mix(.62, .42, smoothstep(.10, .85, uWet)) + .08 * vn(p * 40.); gSpec = .72; }
    // captain / wrist tape
    if (ax > .5 && ax < .522 && p.y < 1.2) { col = mix(col, vec3(.92), uCaptain); }
  } else if (gReg < 1.5 || (gReg > 5.5 && gReg < 6.5)) {
    float u = (ax - .187) * .7071 - (p.y - 1.438) * .7071;       // along the arm
    if (gReg > 5.5 && u > .505) {                                  // keeper glove
      vec4 made = glove(p, u); col = uGlove * mix(.72, 1., made.z);          // grey foam in the palm, a white back
      col = mix(mix(mix(col, uShirt2, made.w), uSleeve, made.x), uShirt2, made.y);          // dark stretch cloth, a strap in the colour of his shirt
    } else {
      worn = far * dusky(uSleeve); vec3 line = kitCol - kitSoft;          // what is brighter than the cloth around it and thinner than its pixel has lost its colour to it. That comes back, but nothing gets brighter that is bright already
      col = min(kitCol + line * 1.6 * worn * smoothstep(.03, .08, grey(line)) * (1. - smoothstep(.18, .50, grey(kitCol))), 1.);
      if (gReg > 5.5) col = uSleeve;
      float slack = worn * grow(.024, uSleeve);                              // collar and cuffs grow over the shirt, with a softer edge
      float edge = gReg < 1.5 ? smoothstep(.1745 - 1.5 * slack, .1755 - .5 * slack, u) * step(.24, ax) : 0.;
      float neck = gReg < 1.5 ? smoothstep(.0008 + 1.5 * slack, -.0008 + .5 * slack, collar(p)) : 0.;
      col = mix(col, uAccent, max(edge, neck));
      col = mix(col, uAccent * .25, glyph.g * (1. - glyph.r) * .8); col = mix(col, uNumCol, glyph.r);
    }
  } else if (gReg < 2.5) {
    col = uShorts; worn = far * dusky(uShorts);
    float side = .5 * worn * grow(.048, uShorts), hem = worn * grow(.025, uShorts);
    float sd = smoothstep(.0245 + 1.5 * side, .0235 + .5 * side, abs(p.z + .002)) * step(.12, ax);
    col = mix(col, uAccent, sd);
    col = mix(col, uAccent, smoothstep(.638 + 1.5 * hem, .636 + .5 * hem, p.y) * .9);
    col = mix(col, uAccent, glyph.r);
  } else if (gReg < 3.5) {
    col = uSocks; worn = far * dusky(uSocks);
    float b = step(.422, p.y) + step(.385, p.y) * step(p.y, .400) + step(.355, p.y) * step(p.y, .370);
    col = mix(col, uBand, clamp(b, 0., 1.)) * .92;
  } else {
    float sole = smoothstep(.0215, .0195, p.y);
    float bolt = step(abs(fract((p.z * 9. + p.y * 5.)) - .5), .13) * step(.028, p.y) * step(p.y, .072) * step(-.02, p.z) * step(p.z, .07) * step(.5, abs(vRestN.x));
    col = mix(uBoot, vec3(.02), bolt);
    float mid = abs(ax - .1155), sewn = max(smoothstep(-.0006, .0006, p.z - .112 + mid * .7), smoothstep(.0006, -.0006, p.z + .018 - (p.y - .05) * .55));
    col *= 1. - .16 * sewn;                                        // toe cap and heel counter, a layer of their own
    vec4 tie = laces(p); float inside = tie.w * smoothstep(.0118, .0108, mid);          // the tongue in the shade between the two rows of eyelets
    col = mix(col, uBoot * .30 + .004, inside); col = mix(col, vec3(.09), tie.z);
    col = mix(col, vec3(.80) * tie.y, mix(.62 * tie.w * smoothstep(.020, .014, mid), tie.x, smoothstep(.0060, .0025, gPx)));          // crossing laces, from afar as bright as all of them together
    col = mix(col, uAccent * .8 + .02, sole); col = mix(col, vec3(.42), smoothstep(.0090, .0070, p.y) * .8);          // a dark plate, studs with pale tips
  }
  tailor(p, glyph.r * step(.5, gReg), col);
  // turf + sweat stains accumulated during the match
  float dn = vn(p * 21. + 3.) * .6 + vn(p * 63.) * .4;
  float dirt = uDirt * smoothstep(.36, .92, dn) * smoothstep(.80, .38, p.y) * step(gReg, 4.5);
  col = mix(col, col * .45 + vec3(.050, .072, .016), dirt * .62);
  if (worn > 0.) {          // the form of dark cloth: what looks up to the lamps a little lighter, the rest deeper in its own tone, most where it is as green as the lawn and not at all where it is nearly black. And a narrow edge on top, as the lamps leave it on any polyester
    vec3 n = normalize(vNormal); float deep = worn * dusky(col), up = smoothstep(.15, .75, dot(n, viewMatrix[1].xyz)), rim = 1. - clamp(dot(n, normalize(vViewPosition)), 0., 1.), lawn = smoothstep(.2, .5, 1. - max(col.r, col.b) / max(col.g, .002));
    col *= 1. + deep * mix(-(.10 + .22 * lawn) * smoothstep(.01, .05, grey(col)), .08, up);
    col += deep * .10 * rim * rim * rim * up * mix((col + .02) / (max(col.r, max(col.g, col.b)) + .02), vec3(1.), .5);
  }
  gAO = mix(1., gAO, .92);
  gAO += (1. - gAO) * (1. - gAO) * .42 * (step(.5, gReg) * step(gReg, 2.5) + step(5.5, gReg));          // baked with his arms and legs hanging: in armpit, crotch and hem it is never as black as that, thin cloth lets light through
  gAO = mix(gAO, 1., .75 * (p.x > 0. ? uUp.x : uUp.y) * smoothstep(.17, .05, length(vec2(ax - .205, p.y - 1.33))) * (step(.5, gReg) * step(gReg, 1.5) + step(5.5, gReg)));          // and an arm that is up has opened its armpit: the shade it was baked with is gone, and stretched to the sleeve it would look like a hole
  diffuseColor.rgb = col;
}`,uy=`
attribute vec4 region; ${iy} varying float vReg;`,dy=`vRest = position; vRestN = normal.xyz; vReg = region.x; transformed += gWarp;`,fy=sy+`
varying float vReg; const float gCloth = 0.;
`,py=`
{
  vec3 f = vRest - HO; gBump = vec3(0.); gEye = 0.; gPx = length(fwidth(vRest));
  vec3 V = normalize(vViewPosition), n = normalize(vNormal), t = normalize(vTangent), rn = normalize(vRestN), rt = normalize(vRestT.xyz);          // n and t are where rn and rt have turned to: so the look into his eye turns back with them
  if (vReg > 6.5) diffuseColor.rgb = teeth(f, gPx); else diffuseColor.rgb = eyeball(f, gPx, uSkin * uTone, rn * dot(V, n) + rt * dot(V, t) + cross(rn, rt) * dot(V, cross(n, t)));
  gAO = mix(1., gAO, .92);
}`,my=`
          vec3 rt = normalize(vRestT.xyz), rb = cross(normalize(vRestN), rt) * vRestT.w; if (dot(gBump, gBump) > 0.) normal = normalize(normal - tbn[0] * dot(gBump, rt) - tbn[1] * dot(gBump, rb));`,hy=`
        vec3 occ = mix(vec3(gAO), pow(vec3(max(gAO, .001)), vec3(.55, .90, 1.)), gSkin);      // light that gets lost in a fold of skin comes back red
        { float gl = dot(reflectedLight.indirectDiffuse, vec3(.33, .34, .33)); reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, vec3(gl) * vec3(1.10, .97, .93) * diffuseColor.rgb / max(dot(diffuseColor.rgb, vec3(.33, .34, .33)), .02), gSkin * .75); }      // the lawn must not paint faces green
        reflectedLight.indirectDiffuse *= occ; reflectedLight.indirectSpecular *= gAO * gAO * gSpec; reflectedLight.directDiffuse *= mix(vec3(1.), occ, .55); reflectedLight.directSpecular *= gAO * gSpec;`,gy=`
        float ndv = clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
        float fr = pow(1. - ndv, 3.);
        vec3 dl = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
        outgoingLight += gSkin * dl * vec3(.26, .085, .045) * (fr * .9 + .06) + gCloth * dl * fr * .55;
        // floodlight rim from behind and above: lifts everybody off the grass
        float close = 1. - smoothstep(.0008, .0026, gPx);
        { vec3 up = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz); float rim = pow(1. - ndv, 2.6) * smoothstep(-.25, .75, dot(normal, up)) * mix(1., .35 * min(1.25 * gSpec, 1.), close * gSkin); outgoingLight += (dl * 1.1 + vec3(.05, .058, .075)) * rim * 1.15 * gAO; }`,_y={uTime:{value:0},uWet:{value:.35},envTint:{value:new G(1,1,1)}};function e2(e,t,n,r){let i=e=>({value:new G(e)});return n2(`player`,{uKit:{value:r},uNum:{value:gm(t.num,t.name)},uMask:{value:n.mask},uMask2:{value:n.mask2},uSkin:i(mv[t.skin]),uHair:i(t.hairColor),uShorts:i(e.shorts),uSocks:i(e.socks),uBand:i(e.sockBand),uAccent:i(e.accent),uNumCol:i(e.number),uBoot:i(t.boots),uShirt2:i(e.shirt2),uGlove:i(`#f2f4f6`),uSleeve:i(e.shirt),uBeard:{value:t.beard},uFade:{value:t.fade},uKeeper:{value:+!!t.keeper},uDirt:{value:0},uCaptain:{value:+!!t.band},uSway:{value:new T},uFlap:{value:0},uUp:{value:new w},uTime:_y.uTime,uWet:_y.uWet,uFlood:n_.uFlood,...e0(),...s1(t)},n.normal,{...__,FRAG:__.FRAG+t0.FRAG},{vertHead:ay,vert:oy,fragHead:cy,color:ly,normal:`#include <normal_fragment_maps>
        { float nl = dot(normal, normal); if (!(nl > .01 && nl < 4.)) normal = normalize(vNormal);
          if (gSoft > 0.) normal = normalize(mix(normal, normalize(vNormal), gSoft));${my} }`})}var t2=(e,t)=>n2(`player eyes`,e,t.normal,e1,{vertHead:uy,vert:dy,fragHead:fy,color:py,normal:`{${my} }`});function n2(e,n,r,i,a){let o=new t({normalMap:r,normalScale:new w(1.25,1.25),metalness:0});return o.onBeforeCompile=e=>{Object.assign(e.uniforms,n),e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>`+a.vertHead+i.VERT).replace(`#include <beginnormal_vertex>`,`#include <beginnormal_vertex>`+i.VERT_NORMAL).replace(`#include <begin_vertex>`,`#include <begin_vertex>
`+a.vert),e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>`+a.fragHead+i.FRAG).replace(`#include <lights_physical_pars_fragment>`,`#include <lights_physical_pars_fragment>`+i.FRAG_LIGHT).replace(`#include <map_fragment>`,a.color).replace(`#include <roughnessmap_fragment>`,`float roughnessFactor = gRough;`).replace(`#include <normal_fragment_maps>`,a.normal).replace(`#include <aomap_fragment>`,hy).replace(`#include <opaque_fragment>`,`${gy}
        ${i.FRAG_LAMP}
        #include <opaque_fragment>`)},o.customProgramCacheKey=()=>e,o.userData.u=n,o}var r2=`
vec3 gStrand; float gLock, gWet;
void RE_Direct_Hair(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  vec3 L = directLight.direction, H = normalize(L + geometryViewDir), c = material.diffuseColor; float d = dot(geometryNormal, L), thin = 1. - clamp(dot(geometryNormal, geometryViewDir), 0., 1.);
  #ifdef CURLS
  vec2 k = vec2(0., mix(.7, 1.2, gWet) * pow(max(dot(geometryNormal, H), 0.), mix(9., 26., gWet))); d -= .12;      // they stand in each other's shade
  #else
  vec2 k = vec2(dot(normalize(gStrand + geometryNormal * .10), H), dot(normalize(gStrand - geometryNormal * .12), H)); k = pow(max(1. - k * k, 0.), mix(vec2(26., 7.), vec2(48., 12.), gWet));
  #endif
  reflectedLight.directDiffuse += directLight.color * max((d + .20) / 1.44, 0.) * BRDF_Lambert(c);
  reflectedLight.directSpecular += directLight.color * (smoothstep(-.1, .6, d) * (k.x * mix(.012, .045, gWet) + k.y * (c * .16 + mix(.022, .034, gWet))) * (.15 + 1.7 * gLock * gLock) + (c * .25 + .005) * thin * thin * max(-dot(L, geometryViewDir), 0.));
}
#undef RE_Direct
#define RE_Direct RE_Direct_Hair
`,i2=new Map;function a2(e,n){let r=e+n,i=i2.get(r);return i||(i=new t({color:e,roughness:.6,side:2,alphaToCoverage:!0}),n&&(i.defines={...i.defines,CURLS:``}),i.onBeforeCompile=e=>{e.uniforms.uWet=_y.uWet,e.uniforms.uFlood=n_.uFlood,e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
attribute float edge; varying vec3 vRest, vStr; varying float vEdge;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
      vRest = position; vEdge = edge; { vec3 a = position - vec3(0., .235, -.03); vStr = normalMatrix * (a - normal * dot(a, normal)); }`),e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>
      varying vec3 vRest, vStr; varying float vEdge; uniform float uWet;
      float hh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float hn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }`).replace(`#include <map_fragment>`,`
      #ifdef CURLS
      float px = length(fwidth(vRest)), st = hn(vRest.xy * 330. + vRest.z * 90.) * .5 + hn(vRest.zy * 330. + vRest.x * 90. + 9.) * .5; st = .5 + (st - .5) * 1.5 * (1. - smoothstep(.2, .8, px * 330.)); float fray = st * mix(1.1, 3.2, smoothstep(.055, .090, vRest.z));      // cropped sides are two millimetres thin: only the line itself may fray, or skin shows through like holes
      #else
      vec2 hp = vRest.xz + vec2(0., .036); float ha = atan(hp.x, hp.y), hr = length(hp) * 20. + vRest.y * 15.;            // strands run away from the whirl on the crown
      vec3 fa = 1. - smoothstep(.25, .85, vec3(26., 67., 160.) * length(fwidth(vRest)) / (length(hp) + .003));                    // strands thinner than a pixel melt into their average
      vec3 lock = (vec3(hn(vec2(ha * 26., hr)), hn(vec2(ha * 67. + 3., hr * 1.7)), hn(vec2(ha * 160. + 7., hr * 2.6))) - .5) * fa;
      float st = .5 + dot(lock, vec3(.60, .50, .40)), fray = clamp(.5 + dot(lock, vec3(.70, .75, .90)), 0., 1.) * mix(2.9, 5.8, smoothstep(.028, .080, vRest.z));       // over the forehead single hairs of every length, fewer and fewer down the temple, elsewhere it is cut short
      #endif
      float soft = max(.18, fwidth(vEdge) * .6); diffuseColor.a = smoothstep(-soft, soft, vEdge - fray + .32); if (diffuseColor.a < .3) discard;      // frayed edges instead of a helmet rim. What is left of a pixel there goes to its samples: no blending, no second draw
      gWet = smoothstep(.4, .85, uWet); st = clamp(.5 + (st - .5) * (1. + .5 * gWet), 0., 1.);                                       // rain gathers it in dark strands
      diffuseColor.rgb = (diffuseColor.rgb + .004) * (.45 + 1.1 * st) * mix(.64, 1., smoothstep(.3, 6.5, vEdge)) * (1. - .35 * gWet);          // darker at the roots, where it runs into the painted scalp`).replace(`#include <roughnessmap_fragment>`,`float roughnessFactor = .66 + .28 * st - .15 * gWet;`).replace(`#include <lights_physical_pars_fragment>`,`#include <lights_physical_pars_fragment>`+m_+r2).replace(`#include <aomap_fragment>`,`reflectedLight.indirectSpecular *= .07 + .32 * st;`).replace(`#include <opaque_fragment>`,`{ vec3 V = normalize(vViewPosition), soft = fill(normal, V); float thin = 1. - clamp(dot(normal, V), 0., 1.); outgoingLight += soft * (.75 * diffuseColor.rgb + .16 * gEdge * gLock * thin * thin); }      // the masts behind him catch single strands along the outline, black hair too
      #include <opaque_fragment>`).replace(`#include <normal_fragment_maps>`,`
      vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); float hx = dFdx(st), hy = dFdy(st);
      vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float dt = dot(dpx, r1);
      vec3 bn = abs(dt) * normal - sign(dt) * (hx * r1 + hy * r2) * .0012; float bl = dot(bn, bn); normal = bl > 1e-24 ? bn / sqrt(bl) : normal;
      gLock = st; gStrand = normalize(vStr + (st - .5) * .35 * length(vStr) * normal + 1e-5);`)},i.customProgramCacheKey=()=>`hair`+n,i2.set(r,i),i)}var o2=1.5,s2=new Map,c2=[`uMouth`,`uBrows`,`uLids`,`uMood`],l2=class{kit;look;root=new l;rig;mesh;eyes;hair;mat;pose=me();a;constructor(e,t){this.kit=e,this.look=t;let n=this.a=t.keeper?gv:hv;this.rig=new rn(n.pack.bones);let r=s2.get(e);r||s2.set(e,r={map:hm(e),worn:0}),r.worn++,this.mat=e2(e,t,n,r.map),this.mesh=new ct(n.lod[0],this.mat),this.eyes=new ct(n.eyes[0],t2(this.u,n)),this.mesh.castShadow=this.mesh.receiveShadow=this.eyes.receiveShadow=!0,this.mesh.boundingSphere=this.eyes.boundingSphere=new U(this.rig.bones.root.position,o2),this.mesh.frustumCulled=this.eyes.frustumCulled=!1,this.mesh.onAfterRender=()=>{this.mesh.frustumCulled=this.eyes.frustumCulled=!0},this.eyes.renderOrder=1,this.mesh.onBeforeShadow=()=>this.mesh.geometry.setDrawRange(0,1/0),this.mesh.onAfterShadow=()=>this.mesh.geometry.setDrawRange(0,this.eyes.geometry.drawRange.start),this.mesh.add(this.eyes),this.root.add(this.rig.bones.root,this.mesh);let{list:i,by:a}=this.rig.bones,o=this.rig.fingers=new pn([a.handL,a.handR],n.pack.bones),s=new fv(a,n.pack.bones),c=new nt([...i,...o.list,...s.list],[...n.inv.map(e=>e.clone()),...o.inverses,...s.inverses]);for(let e of[this.mesh,this.eyes])e.bind(c,new S);this.u.uUp.value=s.up,t.hair&&(this.hair=new ln(_v[t.hair][0],a2(t.hairColor,t.hair===`afro`||t.hair===`curlytop`)),this.hair.castShadow=!0,this.rig.bones.by.head.add(this.hair)),this.root.scale.set(t.height*t.bulk,t.height,t.height*t.bulk),this.rig.bones.by.head.scale.set(...o1(t))}get u(){return this.mat.userData.u}nod=0;tilt=0;ch=new Float32Array(rh.length);express(e,t){uh(e,t,this.ch),this.show(this.ch)}show(e){c2.forEach((t,n)=>this.u[t].value.set(e[n*4],e[n*4+1],e[n*4+2],e[n*4+3])),this.nod=e[X.nod],this.tilt=e[X.tilt]}setLod(e){this.mesh.geometry!==this.a.lod[e]&&(this.mesh.geometry=this.a.lod[e],this.eyes.geometry=this.a.eyes[e],this.hair&&(this.hair.geometry=_v[this.look.hair][e]))}dispose(){this.u.uNum.value.dispose(),this.mat.dispose(),this.eyes.material.dispose(),this.mesh.skeleton.dispose();let e=s2.get(this.kit);e&&!--e.worn&&(e.map.dispose(),s2.delete(this.kit))}};export{df as A,ip as C,tp as D,hf as E,gf as O,hp as S,_f as T,lm as _,_y as a,fp as b,u_ as c,ig as d,n_ as f,rg as g,i_ as h,ny as i,ui as k,c_ as l,r_ as m,l2 as n,l_ as o,ag as p,mv as r,og as s,pv as t,s_ as u,op as v,rp as w,sp as x,lp as y};