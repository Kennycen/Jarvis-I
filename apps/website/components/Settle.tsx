'use client';
// Everything that moves with Motion holds still for people who ask their computer for less motion.
import { MotionConfig } from 'motion/react';
import type { ReactNode } from 'react';

export const Settle = ({ children }: { children: ReactNode }) => <MotionConfig reducedMotion="user">{children}</MotionConfig>;
