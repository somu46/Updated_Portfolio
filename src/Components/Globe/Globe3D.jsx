"use client";

import React, {
  useRef,
  useMemo,
  useState,
  useCallback,
  Suspense,
} from "react";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Html, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { cn } from "../../lib/utils";



const DEFAULT_EARTH_TEXTURE =
  "https://unpkg.com/three-globe@2.31.0/example/img/earth-blue-marble.jpg";

const DEFAULT_BUMP_TEXTURE =
  "https://unpkg.com/three-globe@2.31.0/example/img/earth-topology.png";

function latLngToVector3(lat, lng, radius) {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);

  const x = -(radius * Math.sin(phi) * Math.cos(theta));
  const z = radius * Math.sin(phi) * Math.sin(theta);
  const y = radius * Math.cos(phi);

  return new THREE.Vector3(x, y, z);
}

function Marker({
  marker,
  radius,
  defaultSize,
  onClick,
  onHover,
}) {
  const [hovered, setHovered] = useState(false);
  const [isVisible, setIsVisible] = useState(true);

  const groupRef = useRef(null);
  const imageGroupRef = useRef(null);

  const { camera } = useThree();

  const surfacePosition = useMemo(() => {
    return latLngToVector3(
      marker.lat,
      marker.lng,
      radius * 1.001
    );
  }, [marker.lat, marker.lng, radius]);

  const topPosition = useMemo(() => {
    return latLngToVector3(
      marker.lat,
      marker.lng,
      radius * 1.18
    );
  }, [marker.lat, marker.lng, radius]);

  const lineHeight =
    topPosition.distanceTo(surfacePosition);

  useFrame(() => {
    if (!imageGroupRef.current) return;

    const worldPos = new THREE.Vector3();

    imageGroupRef.current.getWorldPosition(
      worldPos
    );

    const markerDirection =
      worldPos.clone().normalize();

    const cameraDirection =
      camera.position.clone().normalize();

    const dot =
      markerDirection.dot(cameraDirection);

    setIsVisible(dot > 0.1);
  });

  const handlePointerEnter = useCallback(() => {
    setHovered(true);
    onHover?.(marker);
  }, [marker, onHover]);

  const handlePointerLeave = useCallback(() => {
    setHovered(false);
    onHover?.(null);
  }, [onHover]);

  const handleClick = useCallback(() => {
    onClick?.(marker);
  }, [marker, onClick]);

  const { lineCenter, lineQuaternion } =
    useMemo(() => {
      const center = surfacePosition
        .clone()
        .lerp(topPosition, 0.5);

      const direction = topPosition
        .clone()
        .sub(surfacePosition)
        .normalize();

      const quaternion =
        new THREE.Quaternion();

      quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        direction
      );

      return {
        lineCenter: center,
        lineQuaternion: quaternion,
      };
    }, [surfacePosition, topPosition]);

  return (
    <group
      ref={groupRef}
      visible={isVisible}
    >
      <mesh
        position={lineCenter}
        quaternion={lineQuaternion}
      >
        <cylinderGeometry
          args={[0.003, 0.003, lineHeight, 8]}
        />
        <meshBasicMaterial
          color={
            hovered ? "#ffffff" : "#94a3b8"
          }
          transparent
          opacity={hovered ? 0.9 : 0.6}
        />
      </mesh>

      <mesh
        position={surfacePosition}
        quaternion={lineQuaternion}
      >
        <coneGeometry
          args={[0.015, 0.04, 8]}
        />
        <meshBasicMaterial
          color={
            hovered ? "#f97316" : "#ef4444"
          }
        />
      </mesh>

      <group
        ref={imageGroupRef}
        position={topPosition}
      >
        <Html
          transform
          center
          sprite
          distanceFactor={10}
          style={{
            pointerEvents: isVisible
              ? "auto"
              : "none",
            opacity: isVisible ? 1 : 0,
            transition:
              "opacity 0.15s ease-out",
          }}
        >
          <div
            className={cn(
              "cursor-pointer overflow-hidden rounded-full bg-neutral-900 shadow-lg transition-transform duration-200",
              hovered &&
                "scale-150 shadow-xl ring-1 ring-white/50"
            )}
           style={{
   width:"20px",
   height:"20px"
}}
            onMouseEnter={
              handlePointerEnter
            }
            onMouseLeave={
              handlePointerLeave
            }
            onClick={handleClick}
          >
            <img
              src={marker.src}
              alt={
                marker.label || "Marker"
              }
              className=""
              draggable={false}
            />
            <p className="text-xl test-red-500">{marker.Name}</p>
            <p>{marker.label}</p>
          </div>
        </Html>
      </group>
    </group>
  );
}

function RotatingGlobe({
  config,
  markers,
  onMarkerClick,
  onMarkerHover,
}) {
  const groupRef = useRef(null);

  const [earthTexture, bumpTexture] =
    useTexture([
      config.textureUrl,
      config.bumpMapUrl,
    ]);

  useMemo(() => {
    if (earthTexture) {
      earthTexture.colorSpace =
        THREE.SRGBColorSpace;

      earthTexture.anisotropy = 16;
    }

    if (bumpTexture) {
      bumpTexture.anisotropy = 8;
    }
  }, [earthTexture, bumpTexture]);

  const geometry = useMemo(() => {
    return new THREE.SphereGeometry(
      config.radius,
      64,
      64
    );
  }, [config.radius]);

  return (
    <group ref={groupRef}>
      <mesh geometry={geometry}>
        <meshStandardMaterial
          map={earthTexture}
          bumpMap={bumpTexture}
          bumpScale={
            config.bumpScale * 0.05
          }
          roughness={0.7}
          metalness={0}
        />
      </mesh>

      {markers.map(
        (marker, index) => (
          <Marker
            key={index}
            marker={marker}
            radius={config.radius}
            defaultSize={
              config.markerSize
            }
            onClick={onMarkerClick}
            onHover={onMarkerHover}
          />
        )
      )}
    </group>
  );
}

function Atmosphere({
  radius,
  color,
  intensity,
  blur,
}) {
  const fresnelPower =
    Math.max(0.5, 5 - blur);

  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        atmosphereColor: {
          value: new THREE.Color(
            color
          ),
        },
        intensity: {
          value: intensity,
        },
        fresnelPower: {
          value: fresnelPower,
        },
      },
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
    });
  }, [
    color,
    intensity,
    fresnelPower,
  ]);

  return (
    <mesh scale={[1.12,1.12,1.12]}>
      <sphereGeometry
        args={[radius,64,32]}
      />
      <primitive
        object={material}
        attach="material"
      />
    </mesh>
  );
}

function LoadingFallback() {
  return (
    <Html center>
      <div className="text-white">
        Loading globe...
      </div>
    </Html>
  );
}

const defaultConfig = {
  radius:2,
  textureUrl:DEFAULT_EARTH_TEXTURE,
  bumpMapUrl:DEFAULT_BUMP_TEXTURE,
  showAtmosphere:false,
  atmosphereColor:"#4da6ff",
  atmosphereIntensity:0.5,
  atmosphereBlur:2,
  bumpScale:1,
  autoRotateSpeed:0.3,
  enableZoom:false,
  enablePan:false,
  minDistance:5,
  maxDistance:15,
  markerSize:0.06,
};

export default function Globe3D({
  markers=[],
  config={},
  className,
  onMarkerClick,
  onMarkerHover,
}) {

  const mergedConfig=useMemo(
    ()=>({
      ...defaultConfig,
      ...config
    }),
    [config]
  )

  return (
    <div
      className={cn(
        "relative h-[500px] w-full",
        className
      )}
    >
     <Canvas
  gl={{
    antialias: true,
    alpha: true,
  }}
  dpr={[1, 2]}
  camera={{
    fov: 45,
    near: 0.1,
    far: 1000,
    position: [0, 0, mergedConfig.radius * 3.5],
  }}
>
  <ambientLight intensity={0.8} />

  <directionalLight
    position={[10, 5, 10]}
    intensity={2}
  />

  <directionalLight
    position={[-5, 2, -5]}
    intensity={1}
  />

  <Suspense fallback={<LoadingFallback />}>
    <RotatingGlobe
      config={mergedConfig}
      markers={markers}
      onMarkerClick={onMarkerClick}
      onMarkerHover={onMarkerHover}
    />

    {mergedConfig.showAtmosphere && (
      <Atmosphere
        radius={mergedConfig.radius}
        color={mergedConfig.atmosphereColor}
        intensity={mergedConfig.atmosphereIntensity}
        blur={mergedConfig.atmosphereBlur}
      />
    )}

    <OrbitControls
      makeDefault
      autoRotate
      autoRotateSpeed={0.5}
      enablePan={false}
      enableZoom={false}
      enableDamping
    />
  </Suspense>
</Canvas>
    </div>
  );
}