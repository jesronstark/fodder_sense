import { motion } from 'framer-motion';
import { ArrowRight, Cloud, Cpu, Droplets, MonitorSmartphone, ThermometerSun } from 'lucide-react';

const STEPS = [
  {
    icon: ThermometerSun,
    title: 'Sensors',
    desc: 'DHT22 & HC-SR04 measure temp, humidity & water depth',
    color: 'from-amber-500 to-orange-500',
  },
  {
    icon: Cpu,
    title: 'ESP32 Controller',
    desc: 'Reads sensors every 5s with offline safety failsafes',
    color: 'from-emerald-600 to-brand-700',
  },
  {
    icon: Cloud,
    title: 'Cloud API & DB',
    desc: 'Express API + MongoDB (Mongoose) stores live telemetry and automation state',
    color: 'from-sky-500 to-blue-600',
  },
  {
    icon: MonitorSmartphone,
    title: 'Live Dashboard',
    desc: 'Real-time Socket.io charts, growth tracker & alerts',
    color: 'from-teal-500 to-emerald-600',
  },
  {
    icon: Droplets,
    title: 'Adaptive Pump',
    desc: 'Mists smarter based on weather, schedule & tank safety',
    color: 'from-cyan-500 to-sky-600',
  },
];

export default function ArchitectureFlow() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-5 gap-4 items-stretch">
      {STEPS.map((step, idx) => {
        const Icon = step.icon;
        return (
          <div key={step.title} className="relative flex flex-col md:flex-row items-center gap-3">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: idx * 0.1, duration: 0.4 }}
              className="flex-1 w-full h-full rounded-2xl border border-earth-200 dark:border-emerald-900 bg-white dark:bg-[#121c16] p-5 text-center shadow-soft flex flex-col items-center justify-center"
            >
              <div
                className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${step.color} text-white flex items-center justify-center shadow-md mb-3`}
              >
                <Icon className="w-7 h-7" />
              </div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-700 dark:text-brand-400">
                Step {idx + 1}
              </span>
              <h3 className="text-base font-bold text-stone-900 dark:text-stone-100 mt-0.5">
                {step.title}
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-1.5 leading-relaxed">
                {step.desc}
              </p>
            </motion.div>

            {idx < STEPS.length - 1 && (
              <div className="hidden md:flex items-center justify-center -mx-1 z-10 text-brand-600 dark:text-brand-400">
                <motion.div
                  animate={{ x: [0, 4, 0] }}
                  transition={{ repeat: Infinity, duration: 1.5, delay: idx * 0.2 }}
                >
                  <ArrowRight className="w-5 h-5" />
                </motion.div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
