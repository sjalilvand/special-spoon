import { Box } from "@mui/material";
import { useI18n } from "../i18n";
import About from "../components/About";
import AppDownload from "../components/AppDownload";
import Academy from "../components/Academy";
import Articles from "../components/Articles";
import BookingSteps from "../components/BookingSteps";
import ConsultForm from "../components/ConsultForm";
import Counselors from "../components/Counselors";
import CtaBand from "../components/CtaBand";
import Faq from "../components/Faq";
import Features from "../components/Features";
import Footer from "../components/Footer";
import Header from "../components/Header";
import Hero from "../components/Hero";
import Services from "../components/Services";
import Stats from "../components/Stats";
import Testimonials from "../components/Testimonials";
import { useEffect } from "react";
import { applySeo } from "../seo";

export default function HomePage() {
  const { t } = useI18n();
  useEffect(() => {
    applySeo({
      title: t("رز دکتر | کلینیک مشاوره و روان‌درمانی؛ نوبت‌دهی آنلاین"),
      description:
        t("رزرو نوبت آنلاین روان‌درمانی و مشاوره در کلینیک رز دکتر با تیمی از مشاوران متخصص در شعب سراسر کشور؛ محیطی امن و محرمانه."),
      path: "/",
    });
  }, []);
  return (
    <Box>
      <Header />
      <Hero />
      <Services />
      <Features />
      <Stats />
      <BookingSteps />
      <Counselors />
      <Academy />
      <About />
      <Articles />
      <Testimonials />
      <AppDownload />
      <Faq />
      <CtaBand />
      <ConsultForm />
      <Footer />
    </Box>
  );
}
