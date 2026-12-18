"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Search } from "lucide-react";
import type { ShippingAddressDto } from "@/lib/types";
import {
  applyDistrictChangeCascade,
  applyProvinceChangeCascade,
  getDistrictSuggestions,
  getWardSuggestions,
  resolveCanonicalProvince,
  searchVnDistricts,
  searchVnProvinces,
  searchVnWards,
} from "@/lib/vn-addresses";

interface ComboboxProps {
  id: string;
  name: string;
  label: string;
  value: string;
  placeholder: string;
  options: string[];
  disabled?: boolean;
  error?: string;
  allowFreeText?: boolean;
  testId?: string;
  onSelectValue: (value: string) => void;
  onBlur?: (value: string) => void;
}

function SearchableSelect({
  id,
  name,
  label,
  value,
  placeholder,
  options,
  disabled = false,
  error,
  allowFreeText = false,
  testId,
  onSelectValue,
  onBlur,
}: ComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setQuery(value);
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setOpen(false);
        if (!allowFreeText && options.length > 0 && !options.includes(query) && query !== value) {
          setQuery(value);
        }
        onBlur?.(allowFreeText ? query : value);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open, allowFreeText, options, query, value, onBlur]);

  const inputClass = `min-h-[46px] w-full rounded-xl border bg-white pl-3.5 pr-9 py-2.5 text-sm text-[#171719] transition-colors focus:outline-none ${
    disabled
      ? "cursor-not-allowed border-[#171719]/10 bg-[#F6F5F2] text-[#595962]"
      : error
        ? "border-[#B91C1C] focus:border-[#B91C1C]"
        : "border-[#171719]/20 focus:border-[#C7381E]"
  }`;

  return (
    <div ref={containerRef} className="relative">
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold text-[#171719]">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name={name}
          data-testid={testId}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          disabled={disabled}
          value={query}
          placeholder={placeholder}
          onFocus={() => {
            if (!disabled) setOpen(true);
          }}
          onChange={(e) => {
            const next = e.target.value;
            setQuery(next);
            if (!disabled) setOpen(true);
            if (allowFreeText) {
              onSelectValue(next);
            }
          }}
          onBlur={() => {
            const matched = options.find(
              (o) => o.trim().toLowerCase() === query.trim().toLowerCase(),
            );
            if (matched && matched !== value) {
              setQuery(matched);
              onSelectValue(matched);
              onBlur?.(matched);
              return;
            }
            if (!allowFreeText && !options.includes(query) && query !== value) {
              setQuery(value);
            }
            onBlur?.(allowFreeText ? query : value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              if (!allowFreeText) setQuery(value);
            } else if (e.key === "Enter" && open && options.length > 0) {
              e.preventDefault();
              const chosen = options[0];
              setQuery(chosen);
              setOpen(false);
              onSelectValue(chosen);
            }
          }}
          className={inputClass}
        />
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          aria-label={`Mở danh sách ${label}`}
          onClick={() => !disabled && setOpen((v) => !v)}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#595962] hover:text-[#171719] disabled:opacity-40"
        >
          <ChevronDown className="h-4 w-4" />
        </button>
      </div>

      {open && !disabled && options.length > 0 && (
        <div
          role="listbox"
          className="absolute z-40 mt-1.5 max-h-60 w-full overflow-y-auto rounded-xl border border-[#171719]/15 bg-white p-1.5 shadow-lg"
        >
          <div className="mb-1 flex items-center gap-1.5 px-2.5 py-1 text-[11px] text-[#595962]">
            <Search className="h-3 w-3 shrink-0" />
            <span>Chọn hoặc gõ có/không dấu để lọc ({options.length})</span>
          </div>
          {options.map((opt) => {
            const selected = opt === value;
            return (
              <button
                key={opt}
                type="button"
                role="option"
                aria-selected={selected}
                onMouseDown={(e) => {
                  e.preventDefault();
                  setQuery(opt);
                  setOpen(false);
                  onSelectValue(opt);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                  selected
                    ? "bg-[#FFF5F2] font-semibold text-[#C7381E]"
                    : "text-[#171719] hover:bg-[#F6F5F2]"
                }`}
              >
                <span>{opt}</span>
              </button>
            );
          })}
        </div>
      )}

      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-xs font-medium text-[#B91C1C]">
          {error}
        </p>
      )}
    </div>
  );
}

export interface VietnamAddressPickerProps {
  value: ShippingAddressDto;
  onChange: (next: ShippingAddressDto) => void;
  errors?: Partial<Record<keyof ShippingAddressDto, string>>;
  onBlurField?: (field: keyof ShippingAddressDto, value: string) => void;
  idPrefix?: string;
}

export function VietnamAddressPicker({
  value,
  onChange,
  errors = {},
  onBlurField,
  idPrefix = "address",
}: VietnamAddressPickerProps) {
  const [provinceSearch, setProvinceSearch] = useState(value.provinceCity);
  const [districtSearch, setDistrictSearch] = useState(value.district);
  const [wardSearch, setWardSearch] = useState(value.ward);
  const [twoTierMode, setTwoTierMode] = useState(false);
  const selectionSeqRef = useRef(0);

  useEffect(() => {
    setProvinceSearch(value.provinceCity);
    setDistrictSearch(value.district);
    setWardSearch(value.ward);
  }, [value.provinceCity, value.district, value.ward]);

  const canonicalProvince = useMemo(
    () => resolveCanonicalProvince(value.provinceCity) ?? value.provinceCity,
    [value.provinceCity],
  );
  const hasCuratedProvinceDistricts = useMemo(
    () => getDistrictSuggestions(canonicalProvince).length > 0,
    [canonicalProvince],
  );
  const provinceOptions = useMemo(
    () =>
      provinceSearch === value.provinceCity
        ? searchVnProvinces("")
        : searchVnProvinces(provinceSearch),
    [provinceSearch, value.provinceCity],
  );
  const districtOptions = useMemo(
    () =>
      districtSearch === value.district
        ? getDistrictSuggestions(canonicalProvince)
        : searchVnDistricts(canonicalProvince, districtSearch),
    [canonicalProvince, districtSearch, value.district],
  );
  const wardOptions = useMemo(
    () =>
      wardSearch === value.ward
        ? getWardSuggestions(canonicalProvince, value.district)
        : searchVnWards(canonicalProvince, value.district, wardSearch),
    [canonicalProvince, value.district, wardSearch, value.ward],
  );
  const hasCuratedWardsForDistrict = useMemo(
    () => getWardSuggestions(canonicalProvince, value.district).length > 0,
    [canonicalProvince, value.district],
  );

  const provinceId = idPrefix === "checkout" ? "checkout-province" : `${idPrefix}-prov`;
  const districtId = idPrefix === "checkout" ? "checkout-district" : `${idPrefix}-dist`;
  const wardId = idPrefix === "checkout" ? "checkout-ward" : `${idPrefix}-ward`;
  const streetId = idPrefix === "checkout" ? "checkout-street" : `${idPrefix}-street`;

  const handleProvinceSelect = (nextProv: string) => {
    const seq = ++selectionSeqRef.current;
    const cascaded = applyProvinceChangeCascade(value, nextProv);
    setProvinceSearch(cascaded.provinceCity);
    setDistrictSearch("");
    setWardSearch("");
    if (seq === selectionSeqRef.current) {
      onChange(cascaded);
    }
  };

  const handleDistrictSelect = (nextDist: string) => {
    const seq = ++selectionSeqRef.current;
    const cascaded = applyDistrictChangeCascade(value, nextDist);
    setDistrictSearch(cascaded.district);
    setWardSearch("");
    if (seq === selectionSeqRef.current) {
      onChange(cascaded);
    }
  };

  const handleWardSelect = (nextWard: string) => {
    const seq = ++selectionSeqRef.current;
    setWardSearch(nextWard);
    if (seq === selectionSeqRef.current) {
      onChange({ ...value, ward: nextWard });
    }
  };

  const isProvinceSelected = Boolean(resolveCanonicalProvince(value.provinceCity));
  const isWardDisabled = !isProvinceSelected || (!twoTierMode && hasCuratedProvinceDistricts && !value.district.trim());

  return (
    <div className="contents">
      <div>
        <SearchableSelect
          id={provinceId}
          name="provinceCity"
          testId={`${idPrefix}-province-picker`}
          label="Tỉnh / Thành phố *"
          value={value.provinceCity}
          placeholder="Chọn Tỉnh / Thành phố"
          options={provinceOptions}
          error={errors.provinceCity}
          allowFreeText={false}
          onSelectValue={(chosen) => {
            handleProvinceSelect(chosen);
          }}
          onBlur={(val) => onBlurField?.("provinceCity", val)}
        />
      </div>

      <div>
        <SearchableSelect
          id={districtId}
          name="district"
          testId={`${idPrefix}-district-picker`}
          label={twoTierMode || !hasCuratedProvinceDistricts ? "Quận / Huyện (tùy chọn)" : "Quận / Huyện *"}
          value={value.district}
          placeholder={
            !isProvinceSelected
              ? "Chọn Tỉnh / Thành phố trước"
              : twoTierMode
                ? "Bỏ trống cho khu vực 2 cấp"
                : hasCuratedProvinceDistricts
                  ? "Chọn Quận / Huyện"
                  : "Nhập Quận / Huyện / Thị xã"
          }
          options={districtOptions}
          disabled={!isProvinceSelected || twoTierMode}
          error={errors.district}
          allowFreeText={!hasCuratedProvinceDistricts}
          onSelectValue={(chosen) => {
            handleDistrictSelect(chosen);
          }}
          onBlur={(val) => onBlurField?.("district", val)}
        />
        <label className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-[#595962]">
          <input
            type="checkbox"
            checked={twoTierMode}
            onChange={(e) => {
              const checked = e.target.checked;
              setTwoTierMode(checked);
              if (checked) {
                onChange({ ...value, district: "", ward: "" });
              }
            }}
            className="h-3.5 w-3.5 accent-[#C7381E]"
          />
          <span>Khu vực hành chính 2 cấp (không sử dụng Quận / Huyện)</span>
        </label>
      </div>

      <div>
        <SearchableSelect
          id={wardId}
          name="ward"
          testId={`${idPrefix}-ward-picker`}
          label="Phường / Xã *"
          value={value.ward}
          placeholder={
            isWardDisabled
              ? "Chọn Quận / Huyện trước"
              : hasCuratedWardsForDistrict
                ? "Chọn Phường / Xã"
                : "Nhập Phường / Xã / Thị trấn"
          }
          options={wardOptions}
          disabled={isWardDisabled}
          error={errors.ward}
          allowFreeText={!hasCuratedWardsForDistrict || twoTierMode}
          onSelectValue={(chosen) => {
            handleWardSelect(chosen);
          }}
          onBlur={(val) => onBlurField?.("ward", val)}
        />
      </div>

      <div>
        <label htmlFor={streetId} className="mb-1.5 block text-xs font-semibold text-[#171719]">
          Số nhà, tên đường *
        </label>
        <input
          id={streetId}
          name="streetDetail"
          data-testid={`${idPrefix}-street-input`}
          type="text"
          required
          autoComplete="street-address"
          value={value.streetDetail}
          onChange={(e) => onChange({ ...value, streetDetail: e.target.value })}
          onBlur={(e) => onBlurField?.("streetDetail", e.target.value)}
          aria-invalid={Boolean(errors.streetDetail)}
          aria-describedby={errors.streetDetail ? `${streetId}-error` : undefined}
          placeholder="142 Nguyễn Thị Minh Khai"
          className={`min-h-[46px] w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-[#171719] transition-colors focus:outline-none ${
            errors.streetDetail
              ? "border-[#B91C1C] focus:border-[#B91C1C]"
              : "border-[#171719]/20 focus:border-[#C7381E]"
          }`}
        />
        {errors.streetDetail && (
          <p id={`${streetId}-error`} role="alert" className="mt-1 text-xs font-medium text-[#B91C1C]">
            {errors.streetDetail}
          </p>
        )}
      </div>
    </div>
  );
}
