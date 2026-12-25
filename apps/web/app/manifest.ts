import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Venda+ by Omega",
    short_name: "Venda+",
    description: "Sistema de vendas e gestão de estoque.",
    start_url: "/",
    display: "standalone",
    background_color: "#f7f8f6",
    theme_color: "#164485",
    icons: [{ src: "/vendamais-simbolo.png", sizes: "any", type: "image/png" }],
  };
}
