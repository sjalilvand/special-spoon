import { useEffect } from "react";
import Clients from "../components/Clients";
import Footer from "../components/Footer";
import Header from "../components/Header";

export default function ClientsPage() {
  useEffect(() => {
    document.title = "مشتریان ما | رز دکتر";
  }, []);

  return (
    <>
      <Header />
      <main><Clients /></main>
      <Footer />
    </>
  );
}
