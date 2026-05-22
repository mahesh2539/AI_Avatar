import { motion } from "framer-motion";

export default function VoiceOrb({ active }) {

  return (
    <motion.div
      animate={{
        scale: active ? [1, 1.2, 1] : 1
      }}
      transition={{
        repeat: Infinity,
        duration: 1
      }}
      style={{
        width: 100,
        height: 100,
        borderRadius: "50%",
        background: "#2563eb",
        margin: "20px auto",
        boxShadow: active
          ? "0 0 40px #2563eb"
          : "0 0 10px #2563eb"
      }}
    />
  );
}