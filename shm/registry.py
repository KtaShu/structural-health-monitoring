"""Canonical sensor schema; units must be declared at ingestion."""
from dataclasses import dataclass
from enum import Enum
from typing import Mapping


class Kind(str, Enum):
    INCLINOMETER = "inclinometer"
    ACCELEROMETER_RMS = "accelerometer_minute_rms"
    STRAIN_GAUGE = "strain_gauge"
    TEMPERATURE = "temperature"


@dataclass(frozen=True)
class Sensor:
    name: str
    kind: Kind
    unit: str
    display: str
    forecast: bool = True


REGISTRY: Mapping[str, Sensor] = {
    "tilt_mrad": Sensor("tilt_mrad", Kind.INCLINOMETER, "mrad", "Inclination"),
    "accel_rms_mm_s2": Sensor("accel_rms_mm_s2", Kind.ACCELEROMETER_RMS, "mm/s²", "Acceleration RMS"),
    "strain_ue": Sensor("strain_ue", Kind.STRAIN_GAUGE, "µε", "Strain"),
    "temperature_c": Sensor("temperature_c", Kind.TEMPERATURE, "°C", "Temperature", False),
}

def units() -> dict[str, str]:
    return {name: sensor.unit for name, sensor in REGISTRY.items()}
