"use client";

import { InputHTMLAttributes, useRef, useState } from "react";
import { formatRussianPhone, parseRussianPhone } from "@/lib/phone";

type Props = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "value" | "defaultValue" | "onChange"
> & {
  defaultValue?: string;
};

function caretForSubscriberDigits(value: string, subscriberDigits: number) {
  if (subscriberDigits <= 0) return value.length;
  let digitsSeen = 0;
  const countryDigits = value.startsWith("+7") || value.startsWith("8") ? 1 : 0;
  for (let index = 0; index < value.length; index += 1) {
    if (/\d/.test(value[index])) {
      digitsSeen += 1;
      if (digitsSeen - countryDigits === subscriberDigits) return index + 1;
    }
  }
  return value.length;
}

export default function PhoneInput({
  defaultValue = "",
  onFocus,
  onBlur,
  onKeyDown,
  ...props
}: Props) {
  const [value, setValue] = useState(() => formatRussianPhone(defaultValue));
  const inputRef = useRef<HTMLInputElement>(null);

  function placeCaret(nextValue: string, subscriberDigits: number) {
    requestAnimationFrame(() => {
      const input = inputRef.current;
      if (!input) return;
      const position = caretForSubscriberDigits(nextValue, subscriberDigits);
      input.setSelectionRange(position, position);
    });
  }

  return (
    <input
      {...props}
      ref={inputRef}
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      value={value}
      pattern="(?:\+7|8) \([0-9]{3}\) [0-9]{3} [0-9]{2} [0-9]{2}"
      title="Введите номер полностью, например +7 (911) 116 91 74"
      onFocus={(event) => {
        onFocus?.(event);
      }}
      onBlur={(event) => {
        if (value === "+7" || value === "8") setValue("");
        onBlur?.(event);
      }}
      onChange={(event) => {
        const rawBeforeCaret = event.currentTarget.value.slice(
          0,
          event.currentTarget.selectionStart ?? undefined,
        );
        const parsedBeforeCaret = parseRussianPhone(rawBeforeCaret);
        const nextValue = formatRussianPhone(event.currentTarget.value);
        setValue(nextValue);
        placeCaret(nextValue, parsedBeforeCaret.subscriber.length);
      }}
      onKeyDown={(event) => {
        if (
          event.key === "Backspace" &&
          event.currentTarget.selectionStart ===
            event.currentTarget.selectionEnd
        ) {
          const caret = event.currentTarget.selectionStart ?? value.length;
          const subscriberBeforeCaret = parseRussianPhone(value.slice(0, caret))
            .subscriber.length;
          if (subscriberBeforeCaret > 0) {
            event.preventDefault();
            const { prefix, subscriber } = parseRussianPhone(value);
            const removeAt = subscriberBeforeCaret - 1;
            const nextSubscriber =
              subscriber.slice(0, removeAt) + subscriber.slice(removeAt + 1);
            const nextValue = formatRussianPhone(`${prefix}${nextSubscriber}`);
            setValue(nextValue);
            placeCaret(nextValue, removeAt);
          } else if (value) {
            event.preventDefault();
            setValue("");
          }
        }
        onKeyDown?.(event);
      }}
    />
  );
}
