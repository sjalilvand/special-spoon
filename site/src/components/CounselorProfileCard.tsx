import cardBgImg from "../assets/15.webp"; // سئو v2.2: فشرده‌سازی 1.6MB→65KB
import { Avatar, Box, Chip, Stack, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";

export const DEFAULT_COUNSELOR_PHOTO = "/assets/counselors/default-counselor.jpg";
export const DEFAULT_PHOTO_COUNSELOR_NAME = "پگاه برومند";

function normName(s: string): string {
  return s
    .replace(/\u064A/g, "\u06CC")
    .replace(/\u0643/g, "\u06A9")
    .replace(/\u200C/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function counselorPhoto(c: { name: string; photo_url?: string | null }): string | null {
  if (c.photo_url) return c.photo_url;
  if (normName(c.name).includes(normName(DEFAULT_PHOTO_COUNSELOR_NAME))) return DEFAULT_COUNSELOR_PHOTO;
  return null;
}

export interface CounselorProfileCardProps {
  name: string;
  photoUrl?: string | null;
  avatarLetter?: string | null;
  subtitle?: string | null;
  chips?: string[];
  ratingNode?: ReactNode;
  children?: ReactNode;
  className?: string;
  variant?: "card" | "profile";
  onClick?: () => void;
}

export default function CounselorProfileCard({
  name, photoUrl, avatarLetter, subtitle, chips = [], ratingNode, children, className, variant = "card", onClick,
}: CounselorProfileCardProps) {
  const isProfile = variant === "profile";
  // فاز ۱۳۳/رفع: اگر عکس در مرورگر لود نشد (قطع درخواست/کندی شبکه)، به‌جای تصویر
  // خراب و سرریز متن alt، آواتار حروفی برگردد (عارضهٔ میدانی ۱۳ آذر)
  const [photoError, setPhotoError] = useState(false);
  useEffect(() => {
    setPhotoError(false);
  }, [photoUrl]);
  const showPhoto = Boolean(photoUrl) && !photoError;

  return (
    <Box
      className={className}
      onClick={onClick}
      sx={{
        position: "relative",
        width: "100%",
        maxWidth: isProfile ? 460 : 390,
        mx: "auto",
        aspectRatio: "2 / 3",
        borderRadius: "26px",
        overflow: "hidden",
        boxShadow: "0 20px 44px -10px rgba(142, 31, 58, 0.24), 0 6px 16px rgba(0, 0, 0, 0.08)",
        border: "1.5px solid rgba(243, 167, 195, 0.65)",
        bgcolor: "#fff7f9",
        userSelect: "none",
      }}
    >
      {/* تصویر قالب رسمی رز دکتر (پرچم ایران، پرچم راه زندگی، گلدان رز و قاب صورتی) */}
      <Box
        component="img"
        src={cardBgImg}
        alt="قالب کارت مشاور رز دکتر"
        sx={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          objectFit: "cover",
          display: "block",
          pointerEvents: "none",
        }}
      />

      {/* عکس یا آواتار مشاور دقیقاً درون دایره سفید بالا-راست قالب */}
      <Box
        sx={{
          position: "absolute",
          top: "18.9%",
          right: "7.8%",
          width: "33.2%",
          aspectRatio: "1 / 1",
          borderRadius: "50%",
          overflow: "hidden",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 2,
          boxShadow: "inset 0 2px 8px rgba(0,0,0,0.12)",
        }}
      >
        {showPhoto ? (
          <Box
            component="img"
            src={photoUrl ?? undefined}
            alt={name}
            onError={() => setPhotoError(true)}
            loading="lazy"
            decoding="async"
            sx={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              display: "block",
            }}
          />
        ) : (
          <Avatar
            sx={{
              width: "100%",
              height: "100%",
              fontSize: { xs: 34, sm: 40 },
              fontWeight: 900,
              color: "#FFFFFF",
              background: "linear-gradient(135deg, #BE185D 0%, #8E1F3A 100%)",
            }}
          >
            {avatarLetter || name.charAt(0)}
          </Avatar>
        )}
      </Box>

      {/* فضای سفید میانی قاب برای نمایش نام، تخصص، شعبه، امتیاز و دکمه رزرو */}
      <Stack
        spacing={0.65}
        alignItems="center"
        justifyContent="center"
        sx={{
          position: "absolute",
          top: "43%",
          bottom: "14.5%",
          right: "8.5%",
          left: "27%",
          zIndex: 3,
          textAlign: "center",
          px: 1,
        }}
      >
        <Typography
          variant={isProfile ? "h5" : "h6"}
          fontWeight={900}
          sx={{
            color: "#8E1F3A",
            fontSize: { xs: "1.05rem", sm: "1.15rem" },
            lineHeight: 1.25,
          }}
        >
          {name}
        </Typography>

        {subtitle && (
          <Typography
            variant="caption"
            sx={{
              color: "#5C4952",
              fontWeight: 700,
              fontSize: "0.75rem",
              lineHeight: 1.35,
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {subtitle}
          </Typography>
        )}

        {chips.length > 0 && (
          <Stack direction="row" spacing={0.5} justifyContent="center" flexWrap="wrap" useFlexGap sx={{ my: 0.3 }}>
            {chips.slice(0, 2).map((label, i) => (
              <Chip
                key={`${label}-${i}`}
                size="small"
                label={label}
                sx={{
                  height: 22,
                  fontSize: "0.68rem",
                  fontWeight: 800,
                  bgcolor: i === 0 ? "#FDECEF" : "#FFF5F7",
                  color: "#8E1F3A",
                  border: "1px solid rgba(223, 102, 116, 0.35)",
                }}
              />
            ))}
          </Stack>
        )}

        {ratingNode && (
          <Stack direction="row" spacing={0.5} alignItems="center" justifyContent="center" sx={{ my: 0.2 }}>
            {ratingNode}
          </Stack>
        )}

        {children && (
          <Box sx={{ pt: 0.5, width: "100%", display: "flex", justifyContent: "center" }}>
            {children}
          </Box>
        )}
      </Stack>
    </Box>
  );
}

