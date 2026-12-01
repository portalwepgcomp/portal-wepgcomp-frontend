"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import Premiacoes from "@/components/Premiacao/Premiacoes";
import Banner from "@/components/UI/Banner";
import Button from "@/components/UI/Button";
import { classeItemMenu } from "@/lib/estilosMenu";
import { Input } from "@/components/UI/Input";

import { ProtectedLayout } from "@/components/ProtectedLayout/protectedLayout";
import { useEdicao } from "@/hooks/useEdicao";
import { useSweetAlert } from "@/hooks/useAlert";
import { PremiacaoProvider, usePremiacao } from "@/hooks/usePremiacao";
import { presentationApi } from "@/services/presentation";
import { edicaoApi } from "@/services/edicao";
import { useAuth } from "@/hooks/useAuth";
import { getErrorMessage } from "@/utils/error";

type Categoria = "banca" | "avaliadores" | "publico";

export default function Premiacao() {
  const { Edicao } = useEdicao();
  const [activeCategory, setActiveCategory] = useState<Categoria>("banca");
  const [searchTerm, setSearchTerm] = useState("");
  return (
    <ProtectedLayout>
      <PremiacaoProvider key={Edicao?.id}>
        <PremiacaoConteudo
          activeCategory={activeCategory}
          onChangeCategory={setActiveCategory}
          searchTerm={searchTerm}
          onChangeSearch={setSearchTerm}
        />
      </PremiacaoProvider>
    </ProtectedLayout>
  );
}

function PremiacaoConteudo({
  activeCategory,
  onChangeCategory,
  searchTerm,
  onChangeSearch,
}: {
  activeCategory: Categoria;
  onChangeCategory: (categoria: Categoria) => void;
  searchTerm: string;
  onChangeSearch: (pesquisa: string) => void;
}) {
  const { Edicao, setEdicao } = useEdicao();
  const [isCalculating, setIsCalculating] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const resetRef = useRef<HTMLDivElement>(null);
  const { showAlert } = useSweetAlert();
  const { atualizarPremiacoes } = usePremiacao();
  const { user } = useAuth();
  const [isUpdatingEvaluationOpen, setIsUpdatingEvaluationOpen] =
    useState(false);
  const isAdmin = user?.level === "Admin";

  const handleToggleEvaluationOpen = async () => {
    const selectedEdition = Edicao;
    if (
      !isAdmin ||
      !selectedEdition?.id ||
      selectedEdition.evaluationOpen === undefined ||
      isUpdatingEvaluationOpen
    ) {
      return;
    }

    const evaluationOpen = !selectedEdition.evaluationOpen;
    setIsUpdatingEvaluationOpen(true);
    try {
      const updated = await edicaoApi.setEvaluationOpen(
        selectedEdition.id,
        evaluationOpen,
      );
      if (updated.id === selectedEdition.id) {
        setEdicao((current) =>
          current && current.id === updated.id
            ? { ...current, evaluationOpen: updated.evaluationOpen }
            : current,
        );
      }
      showAlert({
        icon: "success",
        title: "Votações atualizadas",
        text: evaluationOpen
          ? "As votações foram reabertas."
          : "As votações foram interrompidas.",
      });
    } catch (err: unknown) {
      showAlert({
        icon: "error",
        title: "Erro ao atualizar votações",
        text: getErrorMessage(
          err,
          "Não foi possível alterar o estado das votações.",
        ),
      });
    } finally {
      setIsUpdatingEvaluationOpen(false);
    }
  };

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (resetRef.current && !resetRef.current.contains(e.target as Node)) {
        setResetOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleChangeCategory = (cat: Categoria) => {
    onChangeCategory(cat);
  };

  const handleRecalculateScores = async () => {
    const eventEditionId = Edicao?.id;
    if (!eventEditionId) {
      showAlert({
        icon: "warning",
        title: "Edição não selecionada",
        text: "Selecione uma edição do evento para recalcular as notas.",
      });
      return;
    }

    const res = await showAlert({
      icon: "warning",
      title: "Recalcular Notas?",
      text: "Isso irá recalcular todas as notas ponderadas (Banca, Avaliadores e Público) para a edição atual. Deseja continuar?",
      showCancelButton: true,
      confirmButtonText: "Sim, recalcular",
      cancelButtonText: "Cancelar",
    });

    if (!res.isConfirmed) return;

    setIsCalculating(true);
    let notasRecalculadas = false;
    try {
      await presentationApi.calculateAllScores(eventEditionId);
      notasRecalculadas = true;
      await atualizarPremiacoes(eventEditionId);
      showAlert({
        icon: "success",
        title: "Sucesso!",
        text: "Notas recalculadas com sucesso.",
      });
    } catch (err: unknown) {
      const errorMsg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Erro ao recalcular as notas.";
      showAlert({
        icon: "error",
        title: notasRecalculadas ? "Erro ao atualizar premiações" : "Erro",
        text: notasRecalculadas
          ? "As notas foram recalculadas, mas não foi possível atualizar os rankings. Tente novamente."
          : errorMsg,
      });
    } finally {
      setIsCalculating(false);
    }
  };

  const handleResetScores = async (
    target: "evaluators" | "committee" | "public",
  ) => {
    const eventEditionId = Edicao?.id;
    if (!eventEditionId) {
      showAlert({
        icon: "warning",
        title: "Edição não selecionada",
        text: "Selecione uma edição do evento.",
      });
      return;
    }

    const labels: Record<string, string> = {
      evaluators: "todas as notas da Banca Examinadora",
      committee:
        "todas as atribuições e notas da Comissão Organizadora (Avaliadores)",
      public: "todos os votos do Público",
    };

    const res = await showAlert({
      icon: "warning",
      title: "Atenção: Ação Destrutiva",
      varianteConfirmacao: "primary",
      text: `Tem certeza que deseja resetar ${labels[target]}? Esta ação não pode ser desfeita!`,
      showCancelButton: true,
      confirmButtonText: "Sim, resetar",
      cancelButtonText: "Cancelar",
    });

    if (!res.isConfirmed) return;

    setIsResetting(true);
    setResetOpen(false);
    let resetExecutado = false;
    try {
      if (target === "evaluators") {
        await presentationApi.resetEvaluatorsScores(eventEditionId);
      } else if (target === "committee") {
        await presentationApi.resetCommitteeScores(eventEditionId);
      } else {
        await presentationApi.resetPublicScores(eventEditionId);
      }
      resetExecutado = true;
      await atualizarPremiacoes(eventEditionId);
      showAlert({
        icon: "success",
        title: "Sucesso!",
        text: "Reset efetuado com sucesso.",
      });
    } catch (err: unknown) {
      const errorMsg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Erro ao efetuar o reset.";
      showAlert({
        icon: "error",
        title: resetExecutado ? "Reset efetuado" : "Erro",
        text: resetExecutado
          ? "O reset foi concluído, mas não foi possível atualizar os rankings. Tente novamente."
          : errorMsg,
      });
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="w-full">
      <Banner title="Premiação" />
      <div className="mx-auto w-full max-w-7xl px-4 py-4 sm:px-6 flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <div className="flex w-full max-w-md items-center gap-2">
            <Input
              type="text"
              placeholder="Pesquise pelo nome da apresentação"
              value={searchTerm}
              onChange={(e) => onChangeSearch(e.target.value)}
            />
            <Button
              variante="primary"
              size="lg"
              type="button"
              aria-label="Buscar apresentações"
            >
              <Image
                src="/assets/images/search.svg"
                alt="Search icon"
                width={14}
                height={14}
              />
            </Button>
          </div>

          <Button
            size="lg"
            variante="primary"
            type="button"

            onClick={handleRecalculateScores}
            disabled={isCalculating || isResetting}
          >
            {isCalculating ? "Recalculando..." : "Recalcular"}
          </Button>

          {isAdmin && Edicao?.evaluationOpen !== undefined && (
            <Button
              size="lg"
              variante={Edicao.evaluationOpen ? "danger" : "primary"}
              type="button"
              onClick={handleToggleEvaluationOpen}
              disabled={
                isUpdatingEvaluationOpen || isCalculating || isResetting
              }
              aria-pressed={Edicao.evaluationOpen}
            >
              {isUpdatingEvaluationOpen
                ? "Atualizando..."
                : Edicao.evaluationOpen
                  ? "Interromper votações"
                  : "Reabrir votações"}
            </Button>
          )}

          <div className="relative" ref={resetRef}>
            <Button
              size="lg"
              type="button"
              variante="danger"
              aria-expanded={resetOpen}
              aria-controls="opcoes-reset"

              onClick={() => setResetOpen((v) => !v)}
              disabled={isCalculating || isResetting}
            >
              {isResetting ? "Resetando..." : "Resetar ▾"}
            </Button>
            {resetOpen && (
              <ul
                id="opcoes-reset"
                className="absolute right-0 z-50 mt-1 min-w-[14rem] list-none rounded-md border border-line bg-white py-1 shadow-lg"
              >
                {[
                  {
                    label: "Resetar Scores da Banca",
                    type: "evaluators" as const,
                  },
                  {
                    label: "Resetar Avaliadores",
                    type: "committee" as const,
                  },
                  {
                    label: "Resetar Scores do Público",
                    type: "public" as const,
                  },
                ].map((item) => (
                  <li key={item.type}>
                    <button
                      type="button"
                      className={classeItemMenu}
                      onClick={() => handleResetScores(item.type)}
                      disabled={isResetting}
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {(["banca", "avaliadores", "publico"] as const).map((cat) => (
            <Button
              size="lg"
              key={cat}
              type="button"
              variante={activeCategory === cat ? "secondary" : "outline"}
              aria-pressed={activeCategory === cat}
              className="max-sm:w-full"
              onClick={() => handleChangeCategory(cat)}
            >
              {cat === "banca"
                ? "Banca"
                : cat === "avaliadores"
                  ? "Avaliadores"
                  : "Público"}
            </Button>
          ))}
        </div>

        {!!activeCategory && (
          <Premiacoes categoria={activeCategory} searchValue={searchTerm} />
        )}
      </div>
    </div>
  );
}
